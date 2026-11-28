"""Per-user AI model selections (never API keys or base URLs)."""

from __future__ import annotations

from ..db import execute, query_one
from ..utils.timeutils import now_iso


def get_user_ai_selection(user_id: int) -> dict:
    row = query_one(
        "SELECT text_model_id, vision_model_id FROM user_ai_settings WHERE user_id = ?",
        (user_id,),
    )
    if not row:
        return {"text_model_id": None, "vision_model_id": None}
    return {
        "text_model_id": row["text_model_id"] or None,
        "vision_model_id": row["vision_model_id"] or None,
    }


def save_user_ai_selection(
    user_id: int,
    *,
    text_model_id: str | None,
    vision_model_id: str | None,
) -> dict:
    execute(
        """
        INSERT INTO user_ai_settings
            (user_id, text_model_id, vision_model_id, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
            text_model_id = excluded.text_model_id,
            vision_model_id = excluded.vision_model_id,
            updated_at = excluded.updated_at
        """,
        (user_id, text_model_id, vision_model_id, now_iso()),
    )
    return get_user_ai_selection(user_id)
