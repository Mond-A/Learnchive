"""Structured prompts for exam-paper analysis."""

from __future__ import annotations

BASE_SYSTEM = (
    "You are a careful exam-paper transcription and analysis assistant. "
    "Only use information visible in the supplied material. Never invent a "
    "question, a student answer, or a correct answer. If a detail is unclear, "
    "set needs_review to true and explain it in warnings. Return one JSON object only."
)


def exam_analysis_prompt(*, mode: str, title: str, subject: str, exam_date: str, material: str) -> str:
    mode_instruction = (
        "The paper and the student's answers are in the same material. "
        "Separate each question, the student's answer and the correct answer."
        if mode == "combined"
        else "The paper and the answer sheet are separate materials. "
        "Match answers to questions using question numbers. If a match is uncertain, "
        "set needs_review to true and leave a warning."
    )
    return f"""Task: analyze an exam paper.

Exam title: {title}
Subject: {subject}
Exam date: {exam_date}
Mode: {mode}
{mode_instruction}

Extract only genuinely incorrect questions. For every question return:
- question_no: visible number, or an empty string if absent
- question: full question text
- student_answer: the student's answer, or empty string if not visible
- correct_answer: the correct answer, or empty string if it cannot be determined
- analysis: a concise explanation; mark uncertain reasoning clearly
- knowledge_points: an array of short knowledge-point labels
- is_wrong: true only when the material shows the answer is wrong
- confidence: 0..1 transcription confidence
- needs_review: true when OCR, matching, or answer detection is uncertain

Return exactly:
{{
  "questions": [
    {{
      "question_no": "1",
      "question": "...",
      "student_answer": "...",
      "correct_answer": "...",
      "analysis": "...",
      "knowledge_points": ["..."],
      "is_wrong": true,
      "confidence": 0.8,
      "needs_review": false
    }}
  ],
  "warnings": ["..."]
}}

If no wrong question can be identified, return an empty questions array and a warning.
Do not return Markdown fences.

Material:
<<<
{material}
>>>
"""
