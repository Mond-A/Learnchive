"""Exam paper analysis, persistence, wrong-question and grade linking."""

from __future__ import annotations

import json

from flask import Blueprint, request

from ..db import execute, get_current_user_id, query_all, query_one, transaction
from ..services.exam_service import analyze_exam_paper
from ..utils.exceptions import APIError, NotFound
from ..utils.responses import success
from ..utils.timeutils import now_iso
from ..utils.validators import (
    bool_field,
    choice_field,
    date_field,
    float_field,
    json_body,
    query_int,
    text_field,
)

bp = Blueprint("exams", __name__)
MODES = {"combined", "separate"}
MAX_FILES = 9
MAX_QUESTIONS = 100


def _paper_or_404(user_id: int, paper_id: int):
    row = query_one("SELECT * FROM exam_papers WHERE id = ? AND user_id = ?", (paper_id, user_id))
    if not row:
        raise NotFound("试卷不存在或已被删除")
    return row


def _strings(value, label: str, limit: int = 9) -> list[str]:
    if value in (None, ""):
        return []
    if not isinstance(value, list):
        raise APIError(f"{label}必须是数组", code="VALIDATION_ERROR", status_code=400)
    if len(value) > limit:
        raise APIError(f"{label}最多 {limit} 个文件", code="TOO_MANY_FILES", status_code=400)
    return [str(item).strip() for item in value if str(item).strip()]


def _clean_questions(value, *, allow_include: bool = False) -> list[dict]:
    if not isinstance(value, list) or not value:
        raise APIError("请至少保留一道题目", code="VALIDATION_ERROR", status_code=400)
    if len(value) > MAX_QUESTIONS:
        raise APIError(f"一次最多处理 {MAX_QUESTIONS} 道题", code="VALIDATION_ERROR", status_code=400)
    cleaned = []
    for index, item in enumerate(value):
        if not isinstance(item, dict):
            raise APIError("题目结构无效", code="VALIDATION_ERROR", status_code=400)
        question = str(item.get("question") or "").strip()
        if not question:
            raise APIError(f"第 {index + 1} 题缺少题目内容", code="VALIDATION_ERROR", status_code=400)
        points = item.get("knowledge_points") or []
        if not isinstance(points, list):
            points = []
        confidence = item.get("confidence", 0)
        try:
            confidence = max(0.0, min(1.0, float(confidence)))
        except (TypeError, ValueError):
            confidence = 0.0
        entry = {
            "question_no": str(item.get("question_no") or "")[:40],
            "question": question[:10000],
            "student_answer": str(item.get("student_answer") or "")[:10000],
            "correct_answer": str(item.get("correct_answer") or "")[:10000],
            "analysis": str(item.get("analysis") or "")[:10000],
            "knowledge_points": [str(p).strip()[:80] for p in points if str(p).strip()][:12],
            "is_wrong": item.get("is_wrong") if isinstance(item.get("is_wrong"), bool) else False,
            "confidence": confidence,
            "needs_review": (
                item.get("needs_review")
                if isinstance(item.get("needs_review"), bool)
                else not isinstance(item.get("is_wrong"), bool)
            ),
        }
        if allow_include:
            entry["include_in_errors"] = bool(item.get("include_in_errors", False))
        cleaned.append(entry)
    seen_numbers = set()
    for entry in cleaned:
        number = entry["question_no"].strip()
        if number and number in seen_numbers:
            raise APIError(
                f"题号 {number} 重复，请修改后再保存",
                code="DUPLICATE_QUESTION_NO",
                status_code=400,
            )
        if number:
            seen_numbers.add(number)
    return cleaned


@bp.post("/exams/analyze")
def analyze():
    user_id = get_current_user_id()
    data = json_body()
    title = text_field(data, "title", "考试名称", required=True, max_length=120)
    subject = text_field(data, "subject", "学科", required=True, max_length=30)
    exam_date = date_field(data, "exam_date", "考试日期") or ""
    mode = choice_field(data, "mode", "模式", MODES, default="combined")
    paper_files = _strings(data.get("paper_files"), "试卷文件")
    answer_files = _strings(data.get("answer_files"), "答题卡文件")
    if not paper_files:
        raise APIError("请至少上传一份试卷材料", code="VALIDATION_ERROR", status_code=400)
    if mode == "separate" and not answer_files:
        raise APIError("题卡分离模式必须上传答题卡", code="VALIDATION_ERROR", status_code=400)
    if len(paper_files) + len(answer_files) > MAX_FILES:
        raise APIError(f"一次最多上传 {MAX_FILES} 个文件", code="TOO_MANY_FILES", status_code=400)
    try:
        questions, warnings, ai_info = analyze_exam_paper(
            user_id=user_id,
            title=title,
            subject=subject,
            exam_date=exam_date,
            mode=mode,
            paper_files=paper_files,
            answer_files=answer_files if mode == "separate" else [],
        )
    except ValueError as exc:
        raise APIError(str(exc), code="EXAM_ANALYSIS_FAILED", status_code=422) from exc
    return success(
        {
            "title": title,
            "subject": subject,
            "exam_date": exam_date,
            "mode": mode,
            "paper_files": paper_files,
            "answer_files": answer_files if mode == "separate" else [],
            "questions": questions,
            "warnings": warnings,
        },
        ai=ai_info,
    )


@bp.post("/exams")
def create_paper():
    user_id = get_current_user_id()
    data = json_body()
    title = text_field(data, "title", "考试名称", required=True, max_length=120)
    subject = text_field(data, "subject", "学科", required=True, max_length=30)
    exam_date = date_field(data, "exam_date", "考试日期") or ""
    mode = choice_field(data, "mode", "模式", MODES, default="combined")
    paper_files = _strings(data.get("paper_files"), "试卷文件")
    answer_files = _strings(data.get("answer_files"), "答题卡文件")
    if len(paper_files) + len(answer_files) > MAX_FILES:
        raise APIError(f"一次最多上传 {MAX_FILES} 个文件", code="TOO_MANY_FILES", status_code=400)
    if mode == "separate" and not answer_files:
        raise APIError("题卡分离模式必须上传答题卡", code="VALIDATION_ERROR", status_code=400)
    questions = _clean_questions(data.get("questions"), allow_include=True)
    if not paper_files:
        raise APIError("试卷文件不能为空", code="VALIDATION_ERROR", status_code=400)
    score = float_field(data, "score", "得分", default=None, minimum=0, maximum=100000)
    max_score = float_field(data, "max_score", "满分", default=100, minimum=1, maximum=100000)
    if score is not None and score > max_score:
        raise APIError("得分不能大于满分", code="VALIDATION_ERROR", status_code=400)
    record_grade = bool_field(data, "record_grade", False)
    if record_grade and score is None:
        raise APIError("记录成绩时必须填写得分", code="VALIDATION_ERROR", status_code=400)
    timestamp = now_iso()
    with transaction() as db:
        cursor = db.execute(
            """
            INSERT INTO exam_papers
                (user_id, title, subject, exam_date, mode, score, max_score,
                 status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'analyzed', ?, ?)
            """,
            (user_id, title, subject, exam_date, mode, score, max_score, timestamp, timestamp),
        )
        paper_id = int(cursor.lastrowid)
        for role, urls in (("paper", paper_files), ("answer_sheet", answer_files)):
            if mode != "separate" and role == "answer_sheet":
                continue
            for order, url in enumerate(urls):
                upload = query_one(
                    "SELECT id FROM uploads WHERE stored_filename = ? AND user_id = ?",
                    (url.rsplit("/", 1)[-1], user_id),
                )
                if not upload:
                    raise APIError("引用的上传文件不存在", code="FILE_NOT_FOUND", status_code=404)
                db.execute(
                    """INSERT OR IGNORE INTO exam_paper_files
                       (paper_id, upload_id, role, sort_order, created_at)
                       VALUES (?, ?, ?, ?, ?)""",
                    (paper_id, upload["id"], role, order, timestamp),
                )
        for item in questions:
            question_cursor = db.execute(
                """INSERT INTO exam_questions
                   (paper_id, question_no, question, student_answer, correct_answer,
                    analysis, knowledge_points, is_wrong, confidence, needs_review,
                    created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    paper_id,
                    item["question_no"],
                    item["question"],
                    item["student_answer"],
                    item["correct_answer"],
                    item["analysis"],
                    json.dumps(item["knowledge_points"], ensure_ascii=False),
                    1 if item["is_wrong"] else 0,
                    item["confidence"],
                    1 if item["needs_review"] else 0,
                    timestamp,
                    timestamp,
                ),
            )
            question_id = int(question_cursor.lastrowid)
            if not item["is_wrong"] or not item["include_in_errors"]:
                continue
            duplicate = db.execute(
                "SELECT 1 FROM error_records WHERE user_id = ? AND paper_id = ? AND paper_question_id = ?",
                (user_id, paper_id, question_id),
            ).fetchone()
            if duplicate:
                continue
            db.execute(
                """INSERT INTO error_records
                   (user_id, subject, question, student_answer, correct_answer,
                    analysis, knowledge_points, mastery, source, paper_id,
                    paper_question_id, exam_date, question_no, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, 'new', 'exam_analysis', ?, ?, ?, ?, ?, ?)""",
                (
                    user_id,
                    subject,
                    item["question"],
                    item["student_answer"],
                    item["correct_answer"],
                    item["analysis"],
                    json.dumps(item["knowledge_points"], ensure_ascii=False),
                    paper_id,
                    question_id,
                    exam_date,
                    item["question_no"],
                    timestamp,
                    timestamp,
                ),
            )
        if record_grade:
            existing = db.execute(
                "SELECT id FROM grades WHERE user_id = ? AND paper_id = ?",
                (user_id, paper_id),
            ).fetchone()
            if existing:
                db.execute(
                    "UPDATE grades SET score = ?, max_score = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                    (score, max_score, timestamp, existing["id"], user_id),
                )
            else:
                db.execute(
                    """INSERT INTO grades
                       (user_id, subject, exam_name, score, max_score, exam_date,
                        notes, paper_id, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        user_id,
                        subject,
                        title,
                        score,
                        max_score,
                        exam_date or timestamp[:10],
                        "由试卷分析生成",
                        paper_id,
                        timestamp,
                        timestamp,
                    ),
                )
    return success(_paper_payload(user_id, paper_id), status=201, message="试卷分析已保存")


def _paper_payload(user_id: int, paper_id: int) -> dict:
    paper = _paper_or_404(user_id, paper_id)
    questions = query_all(
        "SELECT * FROM exam_questions WHERE paper_id = ? ORDER BY id",
        (paper_id,),
    )
    files = query_all(
        """SELECT f.*, u.stored_filename, u.original_name, u.content_type, u.kind
           FROM exam_paper_files f JOIN uploads u ON u.id = f.upload_id
           WHERE f.paper_id = ? ORDER BY f.role, f.sort_order, f.id""",
        (paper_id,),
    )
    error_count = query_one(
        "SELECT COUNT(*) AS count FROM error_records WHERE user_id = ? AND paper_id = ?",
        (user_id, paper_id),
    )
    grade = query_one("SELECT * FROM grades WHERE user_id = ? AND paper_id = ?", (user_id, paper_id))
    return {
        "paper": {
            "id": paper["id"],
            "title": paper["title"],
            "subject": paper["subject"],
            "exam_date": paper["exam_date"],
            "mode": paper["mode"],
            "score": paper["score"],
            "max_score": paper["max_score"],
            "status": paper["status"],
            "created_at": paper["created_at"],
            "updated_at": paper["updated_at"],
            "file_count": len(files),
            "error_count": error_count["count"] if error_count else 0,
            "grade_id": grade["id"] if grade else None,
        },
        "questions": [
            {
                "id": row["id"],
                "question_no": row["question_no"],
                "question": row["question"],
                "student_answer": row["student_answer"],
                "correct_answer": row["correct_answer"],
                "analysis": row["analysis"],
                "knowledge_points": json.loads(row["knowledge_points"] or "[]"),
                "is_wrong": bool(row["is_wrong"]),
                "confidence": row["confidence"],
                "needs_review": bool(row["needs_review"]),
            }
            for row in questions
        ],
        "files": [
            {
                "id": row["id"],
                "role": row["role"],
                "url": f"/uploads/{row['stored_filename']}",
                "original_name": row["original_name"],
                "content_type": row["content_type"],
                "kind": row["kind"],
            }
            for row in files
        ],
    }


@bp.get("/exams")
def list_papers():
    user_id = get_current_user_id()
    limit = query_int("limit", 50, minimum=1, maximum=200)
    rows = query_all(
        "SELECT * FROM exam_papers WHERE user_id = ? ORDER BY COALESCE(exam_date, created_at) DESC, id DESC LIMIT ?",
        (user_id, limit),
    )
    papers = [_paper_payload(user_id, row["id"])["paper"] for row in rows]
    return success({"papers": papers})


@bp.get("/exams/<int:paper_id>")
def get_paper(paper_id: int):
    return success(_paper_payload(get_current_user_id(), paper_id))


@bp.delete("/exams/<int:paper_id>")
def delete_paper(paper_id: int):
    user_id = get_current_user_id()
    _paper_or_404(user_id, paper_id)
    execute("DELETE FROM exam_papers WHERE id = ? AND user_id = ?", (paper_id, user_id))
    return success({"deleted_id": paper_id}, message="试卷记录已删除")
