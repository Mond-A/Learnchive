"""Spaced-repetition flashcard CRUD and review flow."""

from __future__ import annotations

from datetime import date, timedelta

from flask import Blueprint, jsonify, request

from ..db import execute, get_current_user_id, query_all, query_one
from ..services.achievements import evaluate_achievements
from ..services.ai_service import AIService
from ..services.flashcard_prompts import (
    GENERATION_SYSTEM,
    SAFETY_SYSTEM,
    generation_prompt,
    safety_prompt,
)
from ..utils.exceptions import AIServiceError, APIError, NotFound
from ..utils.responses import success
from ..utils.serializers import serialize_flashcard
from ..utils.timeutils import now_iso, today_iso
from ..utils.validators import bool_field, int_field, json_body, query_int, text_field

bp = Blueprint("flashcards", __name__)

INTERVALS = [1, 1, 2, 4, 7, 14]


def _safety_error(message: str, code: str):
    """Keep the flashcard safety contract structured while retaining HTTP errors."""
    return (
        jsonify(
            {
                "ok": False,
                "status": "error",
                "error": {"code": code, "message": message},
            }
        ),
        503,
    )


def _get_card_or_404(user_id: int, card_id: int):
    row = query_one(
        "SELECT * FROM flashcards WHERE id = ? AND user_id = ?", (card_id, user_id)
    )
    if not row:
        raise NotFound("闪卡不存在或已被删除")
    return row


def _validate_note_id(user_id: int, note_id):
    if note_id in (None, ""):
        return None
    try:
        note_id = int(note_id)
    except (TypeError, ValueError) as exc:
        raise APIError("笔记 ID 无效", code="VALIDATION_ERROR", status_code=400) from exc
    row = query_one(
        "SELECT id FROM notes WHERE id = ? AND user_id = ?", (note_id, user_id)
    )
    if not row:
        raise APIError("关联的笔记不存在", code="NOTE_NOT_FOUND", status_code=404)
    return note_id


@bp.get("/flashcards")
def list_flashcards():
    user_id = get_current_user_id()
    due_only = bool_field(
        {"value": request.args.get("due_only")}, "value", False
    )
    subject = (request.args.get("subject") or "").strip()
    limit = query_int("limit", 200, minimum=1, maximum=500)
    conditions = ["user_id = ?"]
    params: list = [user_id]
    if due_only:
        conditions.append("(next_review_date IS NULL OR next_review_date <= ?)")
        params.append(today_iso())
    if subject and subject != "all":
        conditions.append("subject = ?")
        params.append(subject)
    rows = query_all(
        f"""
        SELECT * FROM flashcards WHERE {' AND '.join(conditions)}
        ORDER BY COALESCE(next_review_date, '0000-00-00') ASC, id DESC LIMIT ?
        """,
        (*params, limit),
    )
    cards = [serialize_flashcard(row) for row in rows]
    due_count = sum(1 for card in cards if card["is_due"])
    subject_rows = query_all(
        "SELECT DISTINCT subject FROM flashcards WHERE user_id = ? ORDER BY subject",
        (user_id,),
    )
    return success(
        {
            "flashcards": cards,
            "due_count": due_count,
            "total": len(cards),
            "subjects": [row["subject"] for row in subject_rows],
            "filters": {"due_only": due_only, "subject": subject or "all"},
        }
    )


@bp.post("/flashcards/generate")
def generate_flashcards():
    user_id = get_current_user_id()
    data = json_body()
    topic = text_field(data, "topic", "闪卡主题", required=True, max_length=4000)
    subject = text_field(data, "subject", "学科", default="综合", max_length=30) or "综合"
    count = int_field(data, "count", "闪卡数量", default=8, minimum=1, maximum=20)
    save = bool_field(data, "save", False)
    service = AIService.from_app(user_id)
    mode = service.resolve_mode("text")
    if mode.get("mode") != "live":
        return _safety_error(
            "内容安全审查服务暂时不可用，已拒绝生成",
            "AI_SAFETY_UNAVAILABLE",
        )
    try:
        safety, _usage, _info = service.complete_json(
            capability="text",
            system_prompt=SAFETY_SYSTEM,
            user_prompt=safety_prompt(topic),
            validator=lambda value: value,
            temperature=0,
            max_tokens=500,
        )
    except AIServiceError:
        return _safety_error(
            "内容安全审查服务暂时不可用，已拒绝生成",
            "AI_SAFETY_UNAVAILABLE",
        )
    if not isinstance(safety, dict) or safety.get("status") not in {"allowed", "rejected"}:
        return _safety_error(
            "内容安全审查返回异常，已拒绝生成",
            "AI_SAFETY_INVALID",
        )
    if safety.get("status") == "rejected":
        execute(
            """INSERT INTO flashcard_generation_batches
               (user_id, input_text, status, reason, created_at)
               VALUES (?, ?, 'rejected', ?, ?)""",
            (user_id, topic, str(safety.get("reason") or "")[:500], now_iso()),
        )
        return success(
            {
                "status": "rejected",
                "reason": str(safety.get("reason") or "")[:500],
                "message": str(safety.get("message") or "该内容不适合生成学习闪卡")[:500],
            }
        )
    try:
        generated, _usage, _info = service.complete_json(
            capability="text",
            system_prompt=GENERATION_SYSTEM,
            user_prompt=generation_prompt(topic=topic, subject=subject, count=count),
            validator=lambda value: value,
            temperature=0.4,
            max_tokens=4000,
        )
    except AIServiceError as exc:
        raise AIServiceError(
            "闪卡生成服务暂时不可用，请稍后重试",
            code="AI_FLASHCARD_UNAVAILABLE",
            status_code=503,
        ) from exc
    if not isinstance(generated, dict):
        raise APIError("闪卡生成结果无效", code="AI_FLASHCARD_INVALID", status_code=502)
    if generated.get("status") not in {"allowed", "rejected"}:
        raise APIError(
            "闪卡生成返回了无法确认的结构，已拒绝保存",
            code="AI_FLASHCARD_INVALID",
            status_code=502,
        )
    if generated.get("status") == "rejected":
        execute(
            """INSERT INTO flashcard_generation_batches
               (user_id, input_text, status, reason, created_at)
               VALUES (?, ?, 'rejected', ?, ?)""",
            (user_id, topic, str(generated.get("reason") or "")[:500], now_iso()),
        )
        return success(
            {
                "status": "rejected",
                "reason": str(generated.get("reason") or "")[:500],
                "message": str(generated.get("message") or "该内容不适合生成学习闪卡")[:500],
            }
        )
    cards = []
    for item in generated.get("cards") or []:
        if not isinstance(item, dict):
            continue
        front = str(item.get("front") or "").strip()[:1000]
        back = str(item.get("back") or "").strip()[:5000]
        if front and back:
            cards.append({"front": front, "back": back})
        if len(cards) >= count:
            break
    if not cards:
        raise APIError("AI 没有生成可用闪卡，请调整主题后重试", code="AI_FLASHCARD_EMPTY", status_code=422)
    batch_cursor = execute(
        """INSERT INTO flashcard_generation_batches
           (user_id, input_text, status, reason, created_at)
           VALUES (?, ?, 'allowed', '', ?)""",
        (user_id, topic, now_iso()),
    )
    batch_id = batch_cursor.lastrowid
    saved_cards = []
    if save:
        timestamp = now_iso()
        for card in cards:
            cursor = execute(
                """INSERT INTO flashcards
                   (user_id, note_id, front, back, subject, mastery_level,
                    review_count, next_review_date, source_batch_id, created_at, updated_at)
                   VALUES (?, NULL, ?, ?, ?, 0, 0, ?, ?, ?, ?)""",
                (user_id, card["front"], card["back"], subject, today_iso(), batch_id, timestamp, timestamp),
            )
            saved_cards.append(serialize_flashcard(_get_card_or_404(user_id, cursor.lastrowid)))
        evaluate_achievements(user_id)
    return success(
        {
            "status": "allowed",
            "batch_id": batch_id,
            "subject": subject,
            "cards": saved_cards if save else cards,
            "saved": bool(save),
            "warnings": generated.get("warnings") if isinstance(generated.get("warnings"), list) else [],
        },
        status=201 if save else 200,
    )


@bp.post("/flashcards")
def create_flashcard():
    user_id = get_current_user_id()
    data = json_body()
    front = text_field(data, "front", "卡片正面", required=True, max_length=1000)
    back = text_field(data, "back", "卡片背面", required=True, max_length=5000)
    subject = text_field(data, "subject", "学科", default="综合", max_length=30) or "综合"
    note_id = _validate_note_id(user_id, data.get("note_id"))
    next_review_date = data.get("next_review_date") or today_iso()
    if not isinstance(next_review_date, str) or len(next_review_date) != 10:
        next_review_date = today_iso()
    timestamp = now_iso()
    cursor = execute(
        """
        INSERT INTO flashcards
            (user_id, note_id, front, back, subject, mastery_level,
             review_count, next_review_date, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
        """,
        (
            user_id,
            note_id,
            front,
            back,
            subject,
            next_review_date,
            timestamp,
            timestamp,
        ),
    )
    evaluate_achievements(user_id)
    row = _get_card_or_404(user_id, cursor.lastrowid)
    return success(serialize_flashcard(row), status=201, message="闪卡已创建")


@bp.route("/flashcards/<int:card_id>", methods=["PUT", "PATCH"])
def update_flashcard(card_id: int):
    user_id = get_current_user_id()
    existing = _get_card_or_404(user_id, card_id)
    data = json_body()
    fields = {}
    if "front" in data:
        fields["front"] = text_field(data, "front", "卡片正面", required=True, max_length=1000)
    if "back" in data:
        fields["back"] = text_field(data, "back", "卡片背面", required=True, max_length=5000)
    if "subject" in data:
        fields["subject"] = text_field(data, "subject", "学科", default="综合", max_length=30) or "综合"
    if "note_id" in data:
        fields["note_id"] = _validate_note_id(user_id, data.get("note_id"))
    if "mastery_level" in data:
        fields["mastery_level"] = int_field(
            data, "mastery_level", "掌握程度", default=0, minimum=0, maximum=5
        )
    if "next_review_date" in data:
        value = data.get("next_review_date")
        fields["next_review_date"] = value if isinstance(value, str) and len(value) == 10 else None
    if not fields:
        return success(serialize_flashcard(existing), message="没有需要更新的字段")
    fields["updated_at"] = now_iso()
    assignments = ", ".join(f"{column} = ?" for column in fields)
    execute(
        f"UPDATE flashcards SET {assignments} WHERE id = ? AND user_id = ?",
        (*fields.values(), card_id, user_id),
    )
    return success(
        serialize_flashcard(_get_card_or_404(user_id, card_id)), message="闪卡已更新"
    )


@bp.delete("/flashcards/<int:card_id>")
def delete_flashcard(card_id: int):
    user_id = get_current_user_id()
    _get_card_or_404(user_id, card_id)
    execute(
        "DELETE FROM flashcards WHERE id = ? AND user_id = ?", (card_id, user_id)
    )
    return success({"deleted_id": card_id}, message="闪卡已删除")


@bp.post("/flashcards/<int:card_id>/answer")
def answer_flashcard(card_id: int):
    user_id = get_current_user_id()
    card = _get_card_or_404(user_id, card_id)
    data = json_body()
    result = str(data.get("result") or "").strip().lower()
    if result not in {"correct", "incorrect", "unknown"}:
        raise APIError(
            "result 必须是 correct、incorrect 或 unknown",
            code="VALIDATION_ERROR",
            status_code=400,
        )
    mastery = int(card["mastery_level"])
    if result == "correct":
        new_mastery = min(5, mastery + 1)
        interval = INTERVALS[new_mastery]
    else:
        new_mastery = max(0, mastery - 1)
        interval = 0
    next_review = (
        today_iso()
        if interval == 0
        else (date.fromisoformat(today_iso()) + timedelta(days=interval)).isoformat()
    )
    timestamp = now_iso()
    execute(
        """UPDATE flashcards
           SET mastery_level = ?, review_count = review_count + 1,
               last_reviewed_at = ?, next_review_date = ?, last_result = ?, updated_at = ?
           WHERE id = ? AND user_id = ?""",
        (new_mastery, timestamp, next_review, result, timestamp, card_id, user_id),
    )
    updated = _get_card_or_404(user_id, card_id)
    return success(
        {
            "flashcard": serialize_flashcard(updated),
            "result": result,
            "interval_days": interval,
            "in_review_queue": result != "correct",
        }
    )


@bp.post("/flashcards/<int:card_id>/review")
def review_flashcard(card_id: int):
    user_id = get_current_user_id()
    card = _get_card_or_404(user_id, card_id)
    data = json_body()
    rating = int_field(
        data, "rating", "复习评分", default=3, required=True, minimum=0, maximum=5
    )
    mastery = int(card["mastery_level"])
    if rating >= 4:
        new_mastery = min(5, mastery + 1)
    elif rating == 3:
        new_mastery = mastery
    else:
        new_mastery = max(0, mastery - 1)
    interval = INTERVALS[new_mastery]
    next_review = (date.fromisoformat(today_iso()) + timedelta(days=interval)).isoformat()
    timestamp = now_iso()
    execute(
        """
        UPDATE flashcards
        SET mastery_level = ?, review_count = review_count + 1,
            last_reviewed_at = ?, next_review_date = ?, updated_at = ?
        WHERE id = ? AND user_id = ?
        """,
        (new_mastery, timestamp, next_review, timestamp, card_id, user_id),
    )
    updated = _get_card_or_404(user_id, card_id)
    return success(
        {
            "flashcard": serialize_flashcard(updated),
            "interval_days": interval,
            "message": "已记录本次复习",
        }
    )
