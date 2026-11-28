"""Exam-paper analysis: resolve owned files, call the AI gateway, normalize output."""

from __future__ import annotations

from ..utils.uploads import load_uploaded_text, load_upload_data_url, resolve_uploaded_file
from .ai_service import AIService
from .exam_prompts import BASE_SYSTEM, exam_analysis_prompt


def _material(urls: list[str], user_id: int) -> tuple[str, list[str]]:
    text_parts: list[str] = []
    images: list[str] = []
    for index, url in enumerate(urls, start=1):
        _path, row = resolve_uploaded_file(url, user_id)
        if row["kind"] == "document":
            text_parts.append(
                f"[Document {index}: {row['original_name'] or row['stored_filename']}]\n"
                f"{load_uploaded_text(url, user_id)}"
            )
        else:
            images.append(load_upload_data_url(url, user_id))
            text_parts.append(f"[Image {index} supplied as multimodal input]")
    return "\n\n".join(text_parts), images


def analyze_exam_paper(
    *,
    user_id: int,
    title: str,
    subject: str,
    exam_date: str,
    mode: str,
    paper_files: list[str],
    answer_files: list[str],
) -> tuple[list[dict], list[str], dict]:
    paper_text, paper_images = _material(paper_files, user_id)
    answer_text, answer_images = _material(answer_files, user_id)
    material = "\n\n".join(
        part
        for part in (
            "=== PAPER / QUESTION MATERIAL ===\n" + paper_text,
            "=== STUDENT ANSWER MATERIAL ===\n" + answer_text if answer_text else "",
        )
        if part
    )
    images = paper_images + answer_images
    service = AIService.from_app(user_id)
    raw, _usage, ai_info = service.complete_json(
        capability="vision" if images else "text",
        system_prompt=BASE_SYSTEM,
        user_prompt=exam_analysis_prompt(
            mode=mode,
            title=title,
            subject=subject,
            exam_date=exam_date,
            material=material,
        ),
        images=images or None,
        validator=lambda value: value,
        temperature=0.1,
        max_tokens=6000,
    )
    if not isinstance(raw, dict):
        raise ValueError("AI returned an invalid exam result")
    questions = []
    for index, item in enumerate(raw.get("questions") or []):
        if not isinstance(item, dict):
            continue
        question = str(item.get("question") or "").strip()[:10000]
        if not question:
            continue
        confidence = item.get("confidence", 0)
        try:
            confidence = max(0.0, min(1.0, float(confidence)))
        except (TypeError, ValueError):
            confidence = 0.0
        points = item.get("knowledge_points") or []
        if not isinstance(points, list):
            points = []
        raw_is_wrong = item.get("is_wrong")
        is_wrong = raw_is_wrong if isinstance(raw_is_wrong, bool) else False
        raw_needs_review = item.get("needs_review")
        needs_review = raw_needs_review if isinstance(raw_needs_review, bool) else False
        if not isinstance(raw_is_wrong, bool):
            # Missing or malformed AI judgements must never mass-import errors.
            needs_review = True
        questions.append(
            {
                "question_no": str(item.get("question_no") or "")[:40],
                "question": question,
                "student_answer": str(item.get("student_answer") or "")[:10000],
                "correct_answer": str(item.get("correct_answer") or "")[:10000],
                "analysis": str(item.get("analysis") or "")[:10000],
                "knowledge_points": [str(p).strip()[:80] for p in points if str(p).strip()][:12],
                "is_wrong": is_wrong,
                "confidence": confidence,
                "needs_review": needs_review or confidence < 0.75,
            }
        )
        if len(questions) >= 100:
            break
    warnings = raw.get("warnings") or []
    if not isinstance(warnings, list):
        warnings = []
    warnings = [str(item)[:500] for item in warnings][:20]
    if not questions:
        raise ValueError("未能从材料中可靠识别题目，请检查文件清晰度或补充材料")
    return questions, warnings, ai_info
