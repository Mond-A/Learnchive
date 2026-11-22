"""Cross-user authorization tests for v2 exam, error, grade and upload APIs."""

from __future__ import annotations

import io
import sqlite3
import time

from PIL import Image

from .conftest import assert_ok


def _client_for(app, user_id: int):
    client = app.test_client()
    with client.session_transaction() as session:
        session["authenticated"] = True
        session["auth_at"] = int(time.time())
        session["auth_nonce"] = f"test-user-{user_id}"
        session["user_id"] = user_id
        session.permanent = True
    return client


def _add_second_user(app) -> None:
    conn = sqlite3.connect(app.config["DATABASE_PATH"])
    try:
        conn.execute(
            """INSERT OR IGNORE INTO users
               (id, username, display_name, created_at, updated_at)
               VALUES (2, 'other', 'Other', ?, ?)""",
            ("2025-01-01T00:00:00+00:00", "2025-01-01T00:00:00+00:00"),
        )
        conn.commit()
    finally:
        conn.close()


def _png() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (80, 60), (30, 120, 220)).save(buffer, format="PNG")
    return buffer.getvalue()


def _assert_not_found(response):
    assert response.status_code == 404
    payload = response.get_json()
    assert payload["ok"] is False


def test_cross_user_resource_isolation(app):
    _add_second_user(app)
    alice = _client_for(app, 1)
    bob = _client_for(app, 2)
    anonymous = app.test_client()

    upload = assert_ok(
        alice.post(
            "/api/uploads",
            data={"image": (io.BytesIO(_png()), "alice.png")},
            content_type="multipart/form-data",
        ),
        expected_status=201,
    )["data"]
    upload_url = upload["url"]

    paper = assert_ok(
        alice.post(
            "/api/exams",
            json={
                "title": "Alice 的试卷",
                "subject": "数学",
                "exam_date": "2026-05-01",
                "mode": "combined",
                "paper_files": [upload_url],
                "questions": [
                    {
                        "question_no": "1",
                        "question": "Alice 的错题",
                        "student_answer": "A",
                        "correct_answer": "B",
                        "analysis": "Alice only",
                        "is_wrong": True,
                        "include_in_errors": True,
                    }
                ],
            },
        ),
        expected_status=201,
    )["data"]
    paper_id = paper["paper"]["id"]

    error = assert_ok(
        alice.post(
            "/api/errors",
            json={"subject": "数学", "question": "Alice 的独立错题"},
        ),
        expected_status=201,
    )["data"]
    grade = assert_ok(
        alice.post(
            "/api/grades",
            json={
                "subject": "数学",
                "exam_name": "Alice 的成绩",
                "score": 88,
                "max_score": 100,
                "exam_date": "2026-05-01",
            },
        ),
        expected_status=201,
    )["data"]

    # Exam read/delete and file access.
    _assert_not_found(bob.get(f"/api/exams/{paper_id}"))
    _assert_not_found(bob.delete(f"/api/exams/{paper_id}"))
    assert bob.get(upload_url).status_code == 404

    # Bob cannot reuse Alice's upload while creating his own paper.
    _assert_not_found(
        bob.post(
            "/api/exams",
            json={
                "title": "Bob 试图引用 Alice 文件",
                "subject": "数学",
                "mode": "combined",
                "paper_files": [upload_url],
                "questions": [
                    {
                        "question_no": "1",
                        "question": "question",
                        "is_wrong": True,
                        "include_in_errors": True,
                    }
                ],
            },
        )
    )

    # Error read/modify/delete.
    assert all(item["id"] != error["id"] for item in bob.get("/api/errors").get_json()["data"]["errors"])
    _assert_not_found(bob.put(f"/api/errors/{error['id']}", json={"question": "hacked"}))
    _assert_not_found(bob.delete(f"/api/errors/{error['id']}"))

    # Grade read/modify/delete and paper association.
    assert all(item["id"] != grade["id"] for item in bob.get("/api/grades").get_json()["data"]["grades"])
    _assert_not_found(bob.put(f"/api/grades/{grade['id']}", json={"score": 1}))
    _assert_not_found(bob.delete(f"/api/grades/{grade['id']}"))
    _assert_not_found(
        bob.post(
            "/api/grades",
            json={
                "subject": "数学",
                "exam_name": "Bob 试图关联 Alice 试卷",
                "score": 50,
                "max_score": 100,
                "exam_date": "2026-05-01",
                "paper_id": paper_id,
            },
        )
    )

    # Unauthenticated access is rejected by the existing auth middleware.
    assert anonymous.get("/api/exams").status_code == 401
    assert anonymous.get("/api/errors").status_code == 401
    assert anonymous.get("/api/grades").status_code == 401
