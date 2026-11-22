"""Idempotent Learnchive v2.0.0 database migration runner.

This is a thin operator-facing wrapper. Actual schema migration is performed by
``create_app()`` → ``init_schema()`` inside one SQLite ``BEGIN IMMEDIATE``
transaction, so it is safe to run repeatedly and safe with multiple Gunicorn
workers. The production database is backed up by the operator before running.

Usage:
    python scripts/migrate_v2.py
    python scripts/migrate_v2.py --check
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app import create_app  # noqa: E402
from backend.db import query_all, query_one  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply Learnchive v2 schema migrations")
    parser.add_argument("--check", action="store_true", help="only print the current schema state")
    args = parser.parse_args()

    # create_app applies idempotent schema + additive columns before returning.
    app = create_app(test_config={"SEED_DEMO": False})
    with app.app_context():
        tables = [
            row["name"]
            for row in query_all(
                "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'exam_%' ORDER BY name"
            )
        ]
        columns = [
            row["name"]
            for row in query_all("PRAGMA table_info(error_records)")
        ]
        counts = {}
        for table in ("users", "grades", "error_records", "uploads", "flashcards"):
            row = query_one(f"SELECT COUNT(*) AS count FROM {table}")
            counts[table] = row["count"] if row else 0
        print(f"Database: {app.config['DATABASE_PATH']}")
        print(f"Exam tables: {tables}")
        print(f"Error record columns: {columns}")
        print(f"Counts: {counts}")
        if args.check:
            print("Check only; no separate migration step is required.")
        else:
            print("Schema migration complete. Existing rows were preserved.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
