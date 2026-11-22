"""Lightweight per-user rate-limit tests for AI and uploads."""

from __future__ import annotations

import io

from PIL import Image

from .conftest import assert_ok, authenticate_client


def _png() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (60, 60), (20, 120, 200)).save(buffer, format="PNG")
    return buffer.getvalue()


def test_ai_user_limit_returns_429_on_second_post(app_factory):
    app = app_factory(AI_RATE_USER_LIMIT=1, AI_DEMO_MODE="on")
    client = authenticate_client(app)
    payload = {"sentence": "The book is on the desk."}
    first = client.post("/api/ai/sentence/analyze", json=payload)
    assert_ok(first)
    second = client.post("/api/ai/sentence/analyze", json=payload)
    assert second.status_code == 429
    error = second.get_json()["error"]
    assert error["code"] == "RATE_LIMITED"
    assert error["details"]["retry_after"] >= 1


def test_upload_user_limit_returns_429_on_second_post(app_factory):
    app = app_factory(UPLOAD_RATE_USER_LIMIT=1)
    client = authenticate_client(app)
    first = client.post(
        "/api/uploads",
        data={"image": (io.BytesIO(_png()), "first.png")},
        content_type="multipart/form-data",
    )
    assert first.status_code == 201
    second = client.post(
        "/api/uploads",
        data={"image": (io.BytesIO(_png()), "second.png")},
        content_type="multipart/form-data",
    )
    assert second.status_code == 429
    assert second.get_json()["error"]["code"] == "RATE_LIMITED"
