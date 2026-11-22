"""v2.0.0 regression tests: uploads, exam linking and flashcard safety."""

from __future__ import annotations

import io

from docx import Document
from PIL import Image
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from backend.services.ai_service import AIServiceError
from backend.utils.timeutils import today_iso


def test_v2_schema_migration_is_idempotent(app):
    from backend.db import init_schema, query_all

    with app.app_context():
        init_schema(app)
        init_schema(app)
        tables = {
            row["name"]
            for row in query_all("SELECT name FROM sqlite_master WHERE type='table'")
        }
        assert {"exam_papers", "exam_questions", "flashcard_generation_batches"} <= tables
        columns = {
            row["name"] for row in query_all("PRAGMA table_info(error_records)")
        }
        assert {"paper_id", "paper_question_id", "question_no"} <= columns


def _png_bytes(color=(30, 120, 220)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (80, 60), color).save(buffer, format="PNG")
    return buffer.getvalue()


def _docx_bytes(text: str) -> bytes:
    document = Document()
    document.add_heading("学习笔记", level=1)
    document.add_paragraph(text)
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def _pdf_bytes(text: str) -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=300, height=300)
    page = writer.pages[0]
    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        }
    )
    page[NameObject("/Resources")] = DictionaryObject(
        {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})}
    )
    stream = DecodedStreamObject()
    stream.set_data(f"BT /F1 12 Tf 50 150 Td ({text}) Tj ET".encode("latin-1"))
    page[NameObject("/Contents")] = writer._add_object(stream)
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def _upload(client, filename: str, payload: bytes, field: str = "files"):
    return client.post(
        "/api/uploads/batch",
        data={field: [(io.BytesIO(payload), filename)]},
        content_type="multipart/form-data",
    )


def test_upload_batch_enforces_nine_files_and_extracts_docx(client):
    files = [(io.BytesIO(_png_bytes((i, 100, 200))), f"{i}.png") for i in range(9)]
    response = client.post(
        "/api/uploads/batch",
        data={"files": files},
        content_type="multipart/form-data",
    )
    assert response.status_code == 201
    assert response.get_json()["data"]["count"] == 9

    ten = [(io.BytesIO(_png_bytes()), f"{i}.png") for i in range(10)]
    response = client.post(
        "/api/uploads/batch",
        data={"files": ten},
        content_type="multipart/form-data",
    )
    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "TOO_MANY_FILES"

    docx = _docx_bytes("二次函数顶点公式 x=-b/(2a)")
    response = _upload(client, "notes.docx", docx)
    assert response.status_code == 201, response.get_json()
    item = response.get_json()["data"]["files"][0]
    assert item["kind"] == "document"
    assert item["text_length"] > 0
    assert "二次函数" in item["text_preview"]

    response = _upload(client, "paper.pdf", _pdf_bytes("Hello PDF text"))
    assert response.status_code == 201, response.get_json()
    item = response.get_json()["data"]["files"][0]
    assert item["kind"] == "document"
    assert "Hello PDF text" in item["text_preview"]


def test_upload_rejects_fake_docx(client):
    response = _upload(client, "fake.docx", b"PK not a real docx")
    assert response.status_code == 422
    assert response.get_json()["error"]["code"] == "DOCUMENT_PARSE_ERROR"


class _ExamAI:
    @classmethod
    def from_app(cls):
        return cls()

    def complete_json(self, **kwargs):
        return (
            {
                "questions": [
                    {
                        "question_no": "1",
                        "question": "求二次函数顶点。",
                        "student_answer": "x=1",
                        "correct_answer": "x=-b/(2a)",
                        "analysis": "代入顶点公式。",
                        "knowledge_points": ["二次函数"],
                        "is_wrong": True,
                        "confidence": 0.95,
                        "needs_review": False,
                    }
                ],
                "warnings": [],
            },
            {},
            {"provider": "fake", "model": "fake-exam"},
        )


def test_exam_analysis_links_errors_and_grade(client, monkeypatch):
    from backend.services import exam_service

    monkeypatch.setattr(exam_service.AIService, "from_app", _ExamAI.from_app)
    upload = _upload(client, "paper.png", _png_bytes())
    assert upload.status_code == 201
    image_url = upload.get_json()["data"]["files"][0]["url"]

    analyzed = client.post(
        "/api/exams/analyze",
        json={
            "title": "期中数学",
            "subject": "数学",
            "exam_date": "2026-11-20",
            "mode": "combined",
            "paper_files": [image_url],
        },
    )
    assert analyzed.status_code == 200, analyzed.get_json()
    questions = analyzed.get_json()["data"]["questions"]
    assert questions[0]["question_no"] == "1"
    assert questions[0]["is_wrong"] is True

    saved = client.post(
        "/api/exams",
        json={
            "title": "期中数学",
            "subject": "数学",
            "exam_date": "2026-11-20",
            "mode": "combined",
            "paper_files": [image_url],
            "score": 86,
            "max_score": 100,
            "record_grade": True,
            "questions": [
                {**questions[0], "include_in_errors": True},
                {
                    "question_no": "2",
                    "question": "正确题，不进入错题本。",
                    "is_wrong": False,
                    "include_in_errors": False,
                },
            ],
        },
    )
    assert saved.status_code == 201, saved.get_json()
    paper = saved.get_json()["data"]
    paper_id = paper["paper"]["id"]
    assert paper["paper"]["error_count"] == 1
    assert paper["paper"]["grade_id"]

    errors = client.get(f"/api/errors?paper_id={paper_id}")
    assert errors.status_code == 200
    assert len(errors.get_json()["data"]["errors"]) == 1

    detail = client.get(f"/api/exams/{paper_id}")
    assert detail.status_code == 200
    assert len(detail.get_json()["data"]["questions"]) == 2

    analytics = client.get("/api/grades/analytics")
    points = analytics.get_json()["data"]["subject_series"][0]["points"]
    assert points[0]["paper_id"] == paper_id


class _FlashcardAI:
    mode = "live"
    safety = "allowed"
    generation = "allowed"
    raise_safety = False

    @classmethod
    def from_app(cls):
        return cls()

    def resolve_mode(self, capability):
        return {"mode": self.mode}

    def complete_json(self, **kwargs):
        if self.raise_safety:
            raise AIServiceError("upstream unavailable", code="AI_UPSTREAM_ERROR", status_code=502)
        if "content-safety" in kwargs["system_prompt"]:
            if self.safety == "rejected":
                return {"status": "rejected", "reason": "unsafe", "message": "不能生成"}, {}, {}
            return {"status": "allowed", "reason": "study topic"}, {}, {}
        if self.generation == "rejected":
            return {"status": "rejected", "reason": "unsafe output", "message": "不能生成"}, {}, {}
        return (
            {
                "status": "allowed",
                "cards": [
                    {"front": "什么是二次函数？", "back": "形如 y=ax²+bx+c。"},
                    {"front": "顶点公式？", "back": "x=-b/(2a)。"},
                ],
                "warnings": [],
            },
            {},
            {},
        )


def test_flashcard_generation_requires_safety_and_can_be_rejected(client, monkeypatch):
    from backend.routes import flashcards

    monkeypatch.setattr(flashcards.AIService, "from_app", _FlashcardAI.from_app)
    _FlashcardAI.safety = "allowed"
    _FlashcardAI.generation = "allowed"
    _FlashcardAI.raise_safety = False
    response = client.post(
        "/api/flashcards/generate",
        json={"topic": "二次函数", "subject": "数学", "count": 2, "save": False},
    )
    assert response.status_code == 200
    payload = response.get_json()["data"]
    assert payload["status"] == "allowed"
    assert len(payload["cards"]) == 2

    _FlashcardAI.safety = "rejected"
    rejected = client.post(
        "/api/flashcards/generate",
        json={"topic": "不适合的学习内容", "save": True},
    )
    assert rejected.status_code == 200
    assert rejected.get_json()["data"]["status"] == "rejected"
    assert client.get("/api/flashcards").get_json()["data"]["total"] == 0

    _FlashcardAI.safety = "allowed"
    _FlashcardAI.raise_safety = True
    failed = client.post("/api/flashcards/generate", json={"topic": "二次函数"})
    assert failed.status_code == 503
    assert failed.get_json()["error"]["code"] == "AI_SAFETY_UNAVAILABLE"


def test_flashcard_answer_incorrect_enters_review_queue(client):
    created = client.post(
        "/api/flashcards",
        json={"front": "问题", "back": "答案", "subject": "数学"},
    )
    card = created.get_json()["data"]
    response = client.post(f"/api/flashcards/{card['id']}/answer", json={"result": "incorrect"})
    assert response.status_code == 200
    data = response.get_json()["data"]
    assert data["in_review_queue"] is True
    assert data["flashcard"]["next_review_date"] == today_iso()
    assert data["flashcard"]["last_result"] == "incorrect"
