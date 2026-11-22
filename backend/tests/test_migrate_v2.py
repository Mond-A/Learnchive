"""Tests for the operator-facing v2 migration runner and its target safety."""

from __future__ import annotations

import hashlib
import sqlite3
from pathlib import Path

from scripts import migrate_v2

from .test_v2_migration import _create_legacy_database


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _old_schema_state(db: Path) -> tuple[set[str], set[str], set[str]]:
    conn = sqlite3.connect(db)
    try:
        tables = {
            row[0]
            for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }
        columns = {row[1] for row in conn.execute("PRAGMA table_info(grades)")}
        indexes = {
            row[0]
            for row in conn.execute("SELECT name FROM sqlite_master WHERE type='index'")
        }
        return tables, columns, indexes
    finally:
        conn.close()


def _key_data(db: Path) -> tuple:
    conn = sqlite3.connect(db)
    try:
        return (
            conn.execute("SELECT id, username, display_name FROM users").fetchall(),
            conn.execute("SELECT id, score FROM grades").fetchall(),
            conn.execute("SELECT id, question FROM error_records").fetchall(),
            conn.execute("SELECT id, stored_filename FROM uploads").fetchall(),
            conn.execute("SELECT id, front, back FROM flashcards").fetchall(),
        )
    finally:
        conn.close()


def _prepare(tmp_path: Path) -> tuple[Path, Path]:
    db = tmp_path / "legacy.db"
    uploads = tmp_path / "uploads"
    db.parent.mkdir(parents=True, exist_ok=True)
    uploads.mkdir(parents=True, exist_ok=True)
    _create_legacy_database(db)
    return db, uploads


def test_migration_requires_explicit_paths(tmp_path, capsys):
    assert migrate_v2.main([]) == 2
    assert "缺少 database" in capsys.readouterr().err


def test_migration_rejects_relative_database_path(tmp_path, capsys):
    db, uploads = _prepare(tmp_path)
    result = migrate_v2.main(["--database", "relative.db", "--uploads", str(uploads)])
    assert result == 2
    assert "必须是绝对路径" in capsys.readouterr().err
    assert not (tmp_path / "relative.db").exists()


def test_migration_rejects_missing_database_and_uploads(tmp_path, capsys):
    uploads = tmp_path / "uploads"
    uploads.mkdir()
    assert migrate_v2.main(["--database", str(tmp_path / "absent.db"), "--uploads", str(uploads)]) == 2
    assert "不存在" in capsys.readouterr().err

    db, _uploads = _prepare(tmp_path / "other")
    assert migrate_v2.main(["--database", str(db), "--uploads", str(tmp_path / "missing-uploads")]) == 2
    assert "不存在" in capsys.readouterr().err


def test_check_is_read_only_and_does_not_migrate(tmp_path, capsys):
    db, uploads = _prepare(tmp_path)
    before_hash = _sha(db)
    before_state = _old_schema_state(db)
    before_data = _key_data(db)

    result = migrate_v2.main(
        ["--check", "--database", str(db), "--uploads", str(uploads)]
    )
    output = capsys.readouterr().out
    assert result == 0
    assert "Database:" in output
    assert "Uploads:" in output
    assert "no schema or data changes" in output
    assert _sha(db) == before_hash
    assert _old_schema_state(db) == before_state
    assert _key_data(db) == before_data


def test_explicit_target_migrates_only_that_database(tmp_path, capsys):
    db, uploads = _prepare(tmp_path)
    other_db = tmp_path / "other.db"
    _create_legacy_database(other_db)
    other_hash = _sha(other_db)

    result = migrate_v2.main(["--database", str(db), "--uploads", str(uploads)])
    assert result == 0, capsys.readouterr().err
    assert _sha(other_db) == other_hash

    conn = sqlite3.connect(db)
    try:
        columns = {row[1] for row in conn.execute("PRAGMA table_info(grades)")}
        indexes = {
            row[0]
            for row in conn.execute("SELECT name FROM sqlite_master WHERE type='index'")
        }
        assert "paper_id" in columns
        assert {"idx_errors_paper", "idx_grades_paper"} <= indexes
        assert conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 1
        assert conn.execute("SELECT COUNT(*) FROM grades").fetchone()[0] == 1
        assert conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    finally:
        conn.close()


def test_env_file_resolves_absolute_paths(tmp_path, capsys):
    db, uploads = _prepare(tmp_path)
    env_file = tmp_path / "migration.env"
    env_file.write_text(
        f"DATABASE_PATH={db.as_posix()}\nUPLOAD_DIR={uploads.as_posix()}\nSECRET_KEY=not-printed\n",
        encoding="utf-8",
    )
    result = migrate_v2.main(["--env-file", str(env_file)])
    assert result == 0, capsys.readouterr().err
    conn = sqlite3.connect(db)
    try:
        columns = {row[1] for row in conn.execute("PRAGMA table_info(grades)")}
        assert "paper_id" in columns
    finally:
        conn.close()
