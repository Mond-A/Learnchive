"""AI grading sessions for completed homework.

The AI provides feedback, but the session and error-book linkage are stored
locally and scoped to the current user. A session can be graded without a task,
or linked to one completed task from the planner.
"""

from __future__ import annotations

import json

from flask import Blueprint, current_app, request

from ..db import execute, get_current_user_id, query_all, query_one
from ..services.ai_features import AIFeatures
from ..utils.exceptions import APIError, NotFound
from ..utils.request_limits import enforce_user_limit
from ..utils.responses import success
from ..utils.serializers import serialize_error_record
from ..utils.timeutils import now_iso
from ..utils.validators import (
    bool_field,
    float_field,
    int_field,
    json_body,
    query_int,
    text_field,
)

bp = Blueprint("ai_grading", __name__)


@bp.before_request
def _limit_grading_requests():
    if request.method == "POST":
        enforce_user_limit(
            "ai",
            limit=int(current_app.config["AI_RATE_USER_LIMIT"]),
            window=int(current_app.config["AI_RATE_WINDOW_SECONDS"]),
        )


def _session_or_404(user_id: int, session_id: int):
    row = query_one(
        "SELECT * FROM ai_grading_sessions WHERE id = ? AND user_id = ?",
        (session_id, user_id),
    )
    if not row:
        raise NotFound("批阅记录不存在或已被删除")
    return row


def _load_result(row) -> dict:
    try:
        value = json.loads(row["result_json"] or "{}")
    except (TypeError, ValueError):
        value = {}
    return value if isinstance(value, dict) else {}


def _serialize(row) -> dict:
    return {
        "id": row["id"],
        "task_id": row["task_id"],
        "subject": row["subject"],
        "task_title": row["task_title"],
        "question": row["question"],
        "reference_answer": row["reference_answer"],
        "student_answer": row["student_answer"],
        "score": row["score"],
        "max_score": row["max_score"],
        "result": _load_result(row),
        "error_id": row["error_id"],
        "created_at": row["created_at"],
    }


def _error_analysis(result: dict) -> str:
    parts = []
    comment = str(result.get("comment") or "").strip()
    if comment:
        parts.append(comment)
    missing = result.get("missing_points") or []
    if missing:
        points = "；".join(
            str(item.get("point") or "").strip()
            for item in missing[:8]
            if isinstance(item, dict) and str(item.get("point") or "").strip()
        )
        if points:
            parts.append(f"遗漏得分点：{points}")
    improvement = result.get("improvement") or []
    if improvement:
        parts.append("改进建议：" + "；".join(str(item) for item in improvement[:6]))
    return "\n".join(parts)[:10000]


def _create_error(
    user_id: int,
    *,
    subject: str,
    question: str,
    reference_answer: str,
    student_answer: str,
    result: dict,
) -> dict:
    points = [
        str(item.get("point") or "").strip()[:80]
        for item in (result.get("missing_points") or [])[:12]
        if isinstance(item, dict) and str(item.get("point") or "").strip()
    ]
    if not points:
        points = ["AI 批阅"]
    timestamp = now_iso()
    cursor = execute(
        """
        INSERT INTO error_records
            (user_id, subject, question, student_answer, correct_answer,
             analysis, knowledge_points, mastery, source, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'new', 'ai-grading', ?, ?)
        """,
        (
            user_id,
            subject,
            question,
            student_answer,
            reference_answer,
            _error_analysis(result),
            json.dumps(points, ensure_ascii=False),
            timestamp,
            timestamp,
        ),
    )
    row = query_one(
        "SELECT * FROM error_records WHERE id = ? AND user_id = ?",
        (cursor.lastrowid, user_id),
    )
    return serialize_error_record(row)


@bp.get("/ai-grading/history")
def grading_history():
    user_id = get_current_user_id()
    limit = query_int("limit", 20, minimum=1, maximum=100)
    rows = query_all(
        """
        SELECT * FROM ai_grading_sessions
        WHERE user_id = ?
        ORDER BY created_at DESC, id DESC LIMIT ?
        """,
        (user_id, limit),
    )
    return success(
        {
            "sessions": [_serialize(row) for row in rows],
            "total": len(rows),
        }
    )


@bp.post("/ai-grading/grade")
def grade_homework():
    user_id = get_current_user_id()
    data = json_body()
    task_id = int_field(data, "task_id", "作业", default=None, minimum=1)
    task = None
    if task_id is not None:
        task = query_one(
            "SELECT * FROM tasks WHERE id = ? AND user_id = ?",
            (task_id, user_id),
        )
        if not task:
            raise NotFound("作业不存在或已被删除")
        if task["status"] != "completed":
            raise APIError(
                "只能批阅已完成的作业。请先在任务与计划中标记完成。",
                code="TASK_NOT_COMPLETED",
                status_code=400,
            )
    subject = text_field(
        data,
        "subject",
        "学科",
        default=(task["subject"] if task else "综合"),
        max_length=30,
    ) or (task["subject"] if task else "综合")
    question = text_field(data, "question", "题目", max_length=10000)
    if not question.strip() and task:
        question = (task["description"] or task["title"]).strip()
    question = text_field(
        {"question": question}, "question", "题目", required=True, max_length=10000
    )
    reference = text_field(
        data, "reference_answer", "参考答案", required=True, max_length=10000
    )
    student = text_field(data, "student_answer", "学生答案", max_length=10000)
    max_score = float_field(
        data, "max_score", "满分", default=100, minimum=1, maximum=1000
    ) or 100
    add_to_errors = bool_field(data, "add_to_errors", default=True)

    features = AIFeatures(user_id=user_id)
    result, ai_info = features.grade_answer(
        question=question,
        reference_answer=reference,
        student_answer=student,
        max_score=max_score,
        demo=bool_field(data, "demo", default=False),
    )
    timestamp = now_iso()
    cursor = execute(
        """
        INSERT INTO ai_grading_sessions
            (user_id, task_id, subject, task_title, question, reference_answer,
             student_answer, score, max_score, result_json, error_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
        """,
        (
            user_id,
            task_id,
            subject,
            task["title"] if task else "",
            question,
            reference,
            student,
            float(result.get("score") or 0),
            float(result.get("max_score") or max_score),
            json.dumps(result, ensure_ascii=False),
            timestamp,
        ),
    )
    session_id = cursor.lastrowid
    error = None
    if add_to_errors:
        error = _create_error(
            user_id,
            subject=subject,
            question=question,
            reference_answer=reference,
            student_answer=student,
            result=result,
        )
        execute(
            "UPDATE ai_grading_sessions SET error_id = ? WHERE id = ? AND user_id = ?",
            (error["id"], session_id, user_id),
        )
    session = _serialize(_session_or_404(user_id, session_id))
    return success(
        {"session": session, "error": error},
        ai=ai_info,
        status=201,
        message="批阅完成" if not error else "批阅完成，错题已加入错题本",
    )


@bp.post("/ai-grading/<int:session_id>/error")
def add_grading_error(session_id: int):
    user_id = get_current_user_id()
    row = _session_or_404(user_id, session_id)
    if row["error_id"]:
        existing = query_one(
            "SELECT * FROM error_records WHERE id = ? AND user_id = ?",
            (row["error_id"], user_id),
        )
        if existing:
            return success(serialize_error_record(existing), message="这道题已在错题本中")
    result = _load_result(row)
    error = _create_error(
        user_id,
        subject=row["subject"],
        question=row["question"],
        reference_answer=row["reference_answer"],
        student_answer=row["student_answer"],
        result=result,
    )
    execute(
        "UPDATE ai_grading_sessions SET error_id = ? WHERE id = ? AND user_id = ?",
        (error["id"], session_id, user_id),
    )
    return success(error, status=201, message="错题已加入错题本")
