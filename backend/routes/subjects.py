"""Practice progress for the seven subject tools.

The table is additive and owner-scoped.  It stores a compact attempt summary, not
answers or AI payloads; wrong answers continue to live in the existing error book.
"""

from __future__ import annotations

import json

from flask import Blueprint, request

from ..db import execute, get_current_user_id, query_all, query_one
from ..utils.exceptions import APIError
from ..utils.responses import success
from ..utils.timeutils import now_iso
from ..utils.validators import int_field, json_body, text_field

bp = Blueprint("subject_tools", __name__)

SUBJECTS = {"math", "chinese", "english", "biology", "geography", "history", "physics"}


def _detail_json(value) -> str:
    if value is None:
        return "{}"
    if not isinstance(value, dict):
        raise APIError("练习详情必须是对象", code="VALIDATION_ERROR", status_code=400)
    try:
        encoded = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    except (TypeError, ValueError) as exc:
        raise APIError("练习详情无法序列化", code="VALIDATION_ERROR", status_code=400) from exc
    if len(encoded) > 12000:
        raise APIError("练习详情过长", code="VALIDATION_ERROR", status_code=400)
    return encoded


def _serialize(row) -> dict:
    try:
        detail = json.loads(row["detail_json"] or "{}")
    except (TypeError, ValueError):
        detail = {}
    return {
        "id": row["id"],
        "subject": row["subject"],
        "tool": row["tool"],
        "correct": row["correct"],
        "total": row["total"],
        "accuracy": round(row["correct"] / row["total"] * 100, 1) if row["total"] else 0,
        "detail": detail,
        "created_at": row["created_at"],
    }


@bp.post("/subjects/progress")
def record_progress():
    user_id = get_current_user_id()
    data = json_body()
    subject = text_field(data, "subject", "学科", required=True, max_length=30)
    if subject not in SUBJECTS:
        raise APIError("未知的学科", code="VALIDATION_ERROR", status_code=400)
    tool = text_field(data, "tool", "工具", required=True, max_length=80)
    total = int_field(data, "total", "总题数", default=1, minimum=1, maximum=500)
    correct = int_field(data, "correct", "正确数", default=0, minimum=0, maximum=total)
    timestamp = now_iso()
    cursor = execute(
        """
        INSERT INTO subject_tool_attempts
            (user_id, subject, tool, correct, total, detail_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (user_id, subject, tool, correct, total, _detail_json(data.get("detail")), timestamp),
    )
    row = query_one(
        "SELECT * FROM subject_tool_attempts WHERE id = ? AND user_id = ?",
        (cursor.lastrowid, user_id),
    )
    return success(_serialize(row), status=201, message="练习记录已保存")


@bp.get("/subjects/progress")
def get_progress():
    user_id = get_current_user_id()
    subject = (request.args.get("subject") or "").strip()
    conditions = ["user_id = ?"]
    params: list = [user_id]
    if subject and subject != "all":
        if subject not in SUBJECTS:
            raise APIError("未知的学科", code="VALIDATION_ERROR", status_code=400)
        conditions.append("subject = ?")
        params.append(subject)
    where = " AND ".join(conditions)
    rows = query_all(
        f"""
        SELECT * FROM subject_tool_attempts
        WHERE {where}
        ORDER BY created_at DESC, id DESC LIMIT 200
        """,
        (*params,),
    )
    summary_rows = query_all(
        f"""
        SELECT subject, tool, COUNT(*) AS attempts,
               COALESCE(SUM(correct), 0) AS correct,
               COALESCE(SUM(total), 0) AS total
        FROM subject_tool_attempts
        WHERE {where}
        GROUP BY subject, tool
        ORDER BY subject, tool
        """,
        (*params,),
    )
    by_subject: dict[str, dict] = {}
    by_tool: list[dict] = []
    for row in summary_rows:
        item = {
            "subject": row["subject"],
            "tool": row["tool"],
            "attempts": row["attempts"],
            "correct": row["correct"],
            "total": row["total"],
            "accuracy": round(row["correct"] / row["total"] * 100, 1) if row["total"] else 0,
        }
        by_tool.append(item)
        bucket = by_subject.setdefault(
            row["subject"], {"attempts": 0, "correct": 0, "total": 0}
        )
        bucket["attempts"] += row["attempts"]
        bucket["correct"] += row["correct"]
        bucket["total"] += row["total"]
    for bucket in by_subject.values():
        bucket["accuracy"] = (
            round(bucket["correct"] / bucket["total"] * 100, 1) if bucket["total"] else 0
        )
    return success(
        {
            "by_subject": by_subject,
            "by_tool": by_tool,
            "recent": [_serialize(row) for row in rows],
            "total_attempts": sum(item["attempts"] for item in by_tool),
        }
    )
