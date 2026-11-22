"""Explicit, safe Learnchive v2.0.0 migration runner.

The operator must explicitly select the production database and uploads
directory. There is intentionally no default database path and no automatic
``create_app()``/``.env`` lookup: running from the wrong working directory must
never create or migrate an empty database.

Usage:
    python scripts/migrate_v2.py --database /opt/studyflow/data/studyflow.db \
        --uploads /opt/studyflow/data/uploads
    python scripts/migrate_v2.py --check --database ... --uploads ...

``--check`` opens SQLite in read-only/query-only mode and never applies schema
changes. The normal mode applies the same idempotent migration used by app
startup inside one ``BEGIN IMMEDIATE`` transaction.
"""

from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from flask import Flask  # noqa: E402

from backend.db import init_schema  # noqa: E402


class MigrationError(RuntimeError):
    """Operator-facing migration precondition failure."""


def _arg_or_env(args, name: str, env_key: str) -> str:
    value = getattr(args, name)
    if value:
        return str(value)
    if args.env_file:
        from dotenv import dotenv_values

        values = dotenv_values(args.env_file)
        value = values.get(env_key)
        if value:
            return str(value)
    raise MigrationError(
        f"缺少 {name}。请显式传入 --{name}，或通过 --env-file 提供一个绝对路径。"
    )


def _checked_path(raw: str, *, label: str, expect_dir: bool) -> Path:
    path = Path(raw).expanduser()
    if not path.is_absolute():
        raise MigrationError(f"{label}必须是绝对路径，收到：{raw}")
    path = path.resolve()
    if expect_dir:
        if not path.is_dir():
            raise MigrationError(f"{label}不存在或不是目录：{path}")
    elif not path.is_file():
        raise MigrationError(f"{label}不存在或不是普通文件：{path}")
    return path


def _ro_connection(database: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(f"file:{database}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA query_only = ON")
    return conn


def _schema_state(conn: sqlite3.Connection) -> dict:
    tables = [
        row["name"]
        for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
        )
    ]
    if "users" not in tables:
        raise MigrationError("目标数据库没有 users 表，拒绝把它当作 Learnchive 数据库")
    columns = [row["name"] for row in conn.execute("PRAGMA table_info(error_records)")]
    indexes = [
        row["name"]
        for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%' ORDER BY name"
        )
    ]
    counts = {}
    for table in ("users", "grades", "error_records", "uploads", "flashcards"):
        if table in tables:
            counts[table] = conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
    return {"tables": tables, "columns": columns, "indexes": indexes, "counts": counts}


def _print_state(database: Path, uploads: Path, state: dict) -> None:
    print(f"Database: {database}")
    print(f"Uploads:  {uploads}")
    print(f"Exam tables: {[t for t in state['tables'] if t.startswith('exam_')]}")
    print(f"Error record columns: {state['columns']}")
    print(f"Relevant indexes: {[i for i in state['indexes'] if 'paper' in i]}")
    print(f"Counts: {state['counts']}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Apply Learnchive v2 schema migrations")
    parser.add_argument("--database", help="absolute path to the existing production database")
    parser.add_argument("--uploads", help="absolute path to the existing uploads directory")
    parser.add_argument(
        "--env-file",
        help="optional .env file used only to resolve DATABASE_PATH/UPLOAD_DIR",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="read-only schema check; never applies migration",
    )
    args = parser.parse_args(argv)

    try:
        database = _checked_path(
            _arg_or_env(args, "database", "DATABASE_PATH"),
            label="DATABASE_PATH",
            expect_dir=False,
        )
        uploads = _checked_path(
            _arg_or_env(args, "uploads", "UPLOAD_DIR"),
            label="UPLOAD_DIR",
            expect_dir=True,
        )
    except MigrationError as exc:
        print(f"[error] {exc}", file=sys.stderr)
        return 2

    # Refuse to operate on an arbitrary SQLite file that is not a
    # Learnchive database, even when the path was supplied explicitly.
    try:
        ro = _ro_connection(database)
        try:
            before = _schema_state(ro)
        finally:
            ro.close()
    except (sqlite3.DatabaseError, MigrationError) as exc:
        print(f"[error] 无法读取目标数据库：{exc}", file=sys.stderr)
        return 2

    print(f"Database: {database}")
    print(f"Uploads:  {uploads}")
    if args.check:
        _print_state(database, uploads, before)
        print("Check only: read-only; no schema or data changes were made.")
        return 0

    try:
        app = Flask(__name__)
        app.config.update(
            DATABASE_PATH=str(database),
            UPLOAD_DIR=str(uploads),
            TIMEZONE="Asia/Shanghai",
        )
        with app.app_context():
            init_schema(app)
        ro = _ro_connection(database)
        try:
            after = _schema_state(ro)
        finally:
            ro.close()
    except Exception as exc:
        print(f"[error] migration failed and was rolled back: {exc}", file=sys.stderr)
        return 1

    _print_state(database, uploads, after)
    print("Schema migration complete. Existing rows were preserved.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
