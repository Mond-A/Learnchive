"""Regression tests for the v1.1.1 -> v2.0.0 additive migration.

The legacy schema fixture is a verbatim copy of
``git show v1.1.1:backend/schema.sql``. It is intentionally kept under tests so
the regression suite does not depend on the current working tree's schema.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest
from flask import Flask

from backend import db

LEGACY_SCHEMA = Path(__file__).with_name("fixtures") / "v1_1_1_schema.sql"
LEGACY_ROWS = {
    "users": (1, "student", "Legacy"),
    "grades": (10, 1, "数学", "旧期中", 88.0),
    "error_records": (20, 1, "数学", "旧错题", "keep-error"),
    "uploads": (30, 1, "legacy.png", "legacy.png"),
    "flashcards": (40, 1, "旧正面", "旧背面"),
}


def _create_legacy_database(path: Path) -> None:
    conn = sqlite3.connect(path)
    conn.executescript(LEGACY_SCHEMA.read_text(encoding="utf-8"))
    conn.execute(
        """INSERT INTO users
           (id, username, display_name, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)""",
        (*LEGACY_ROWS["users"], "2025-01-01T00:00:00+00:00", "2025-01-01T00:00:00+00:00"),
    )
    conn.execute(
        """INSERT INTO grades
           (id, user_id, subject, exam_name, score, max_score, exam_date,
            notes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 100, ?, ?, ?, ?)""",
        (
            *LEGACY_ROWS["grades"],
            "2025-05-01",
            "keep-grade",
            "2025-05-01T00:00:00+00:00",
            "2025-05-01T00:00:00+00:00",
        ),
    )
    conn.execute(
        """INSERT INTO error_records
           (id, user_id, subject, question, student_answer, correct_answer,
            analysis, knowledge_points, mastery, source, created_at, updated_at)
           VALUES (?, ?, ?, ?, '1', '2', ?, '["二次函数"]', 'new', 'manual', ?, ?)""",
        (
            *LEGACY_ROWS["error_records"],
            "2025-05-01T00:00:00+00:00",
            "2025-05-01T00:00:00+00:00",
        ),
    )
    conn.execute(
        """INSERT INTO uploads
           (id, user_id, stored_filename, original_name, content_type,
            size_bytes, created_at)
           VALUES (?, ?, ?, ?, 'image/png', 123, ?)""",
        (*LEGACY_ROWS["uploads"], "2025-05-01T00:00:00+00:00"),
    )
    conn.execute(
        """INSERT INTO flashcards
           (id, user_id, note_id, front, back, subject, mastery_level,
            review_count, next_review_date, last_reviewed_at, created_at, updated_at)
           VALUES (?, ?, NULL, ?, ?, '数学', 2, 3, '2025-06-01', NULL, ?, ?)""",
        (
            *LEGACY_ROWS["flashcards"],
            "2025-05-01T00:00:00+00:00",
            "2025-05-01T00:00:00+00:00",
        ),
    )
    conn.commit()
    conn.close()


def _columns(conn: sqlite3.Connection, table: str) -> set[str]:
    return {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}


def _assert_legacy_rows(conn: sqlite3.Connection) -> None:
    assert conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 1
    assert conn.execute("SELECT COUNT(*) FROM grades").fetchone()[0] == 1
    assert conn.execute("SELECT COUNT(*) FROM error_records").fetchone()[0] == 1
    assert conn.execute("SELECT COUNT(*) FROM uploads").fetchone()[0] == 1
    assert conn.execute("SELECT COUNT(*) FROM flashcards").fetchone()[0] == 1

    user = conn.execute("SELECT id, username, display_name FROM users").fetchone()
    assert user == LEGACY_ROWS["users"]
    grade = conn.execute(
        "SELECT id, user_id, subject, exam_name, score FROM grades"
    ).fetchone()
    assert grade == LEGACY_ROWS["grades"]
    error = conn.execute(
        "SELECT id, user_id, subject, question, analysis FROM error_records"
    ).fetchone()
    assert error == LEGACY_ROWS["error_records"]
    upload = conn.execute(
        "SELECT id, user_id, stored_filename, original_name FROM uploads"
    ).fetchone()
    assert upload == LEGACY_ROWS["uploads"]
    card = conn.execute(
        "SELECT id, user_id, front, back FROM flashcards"
    ).fetchone()
    assert card == LEGACY_ROWS["flashcards"]


def test_v1_1_1_to_v2_migration_preserves_data_and_is_idempotent(app_factory, tmp_path):
    legacy_db = tmp_path / "legacy.db"
    _create_legacy_database(legacy_db)

    app = app_factory(
        DATABASE_PATH=str(legacy_db),
        UPLOAD_DIR=str(tmp_path / "uploads"),
    )

    conn = sqlite3.connect(legacy_db)
    try:
        _assert_legacy_rows(conn)
        assert {"paper_id", "paper_question_id", "exam_date", "question_no"} <= _columns(
            conn, "error_records"
        )
        assert "paper_id" in _columns(conn, "grades")
        assert {"kind", "extracted_text", "page_count"} <= _columns(conn, "uploads")
        assert {"source_batch_id", "last_result"} <= _columns(conn, "flashcards")
        tables = {
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            )
        }
        assert {
            "exam_papers",
            "exam_paper_files",
            "exam_questions",
            "flashcard_generation_batches",
        } <= tables
        indexes = {
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='index'"
            )
        }
        assert {"idx_errors_paper", "idx_grades_paper"} <= indexes
        assert conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"

        # Repeat the complete migration. It must not duplicate or destroy rows.
        with app.app_context():
            db.init_schema(app)
        _assert_legacy_rows(conn)
        assert conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    finally:
        conn.close()


def test_migration_failure_rolls_back_schema_and_preserves_data(tmp_path, monkeypatch):
    legacy_db = tmp_path / "legacy-failure.db"
    _create_legacy_database(legacy_db)

    app = Flask(__name__)
    app.config.update(
        DATABASE_PATH=str(legacy_db),
        UPLOAD_DIR=str(tmp_path / "uploads"),
        TIMEZONE="Asia/Shanghai",
    )

    def fail_after_columns(_conn):
        raise RuntimeError("injected migration failure")

    monkeypatch.setattr(db, "_ensure_v2_indexes", fail_after_columns)
    with app.app_context():
        with pytest.raises(RuntimeError, match="injected migration failure"):
            db.init_schema(app)

    conn = sqlite3.connect(legacy_db)
    try:
        _assert_legacy_rows(conn)
        assert "paper_id" not in _columns(conn, "grades")
        assert "paper_id" not in _columns(conn, "error_records")
        tables = {
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            )
        }
        assert "exam_papers" not in tables
        assert conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    finally:
        conn.close()
