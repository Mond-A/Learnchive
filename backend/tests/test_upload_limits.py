"""Upload request-size and per-file boundary tests."""

from __future__ import annotations

import io

from PIL import Image

from .conftest import assert_ok, authenticate_client


def _png(size: int = 80) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (size, size), (20, 100, 180)).save(buffer, format="PNG")
    return buffer.getvalue()


def test_oversized_http_request_returns_clear_413(app_factory):
    app = app_factory(MAX_CONTENT_LENGTH=32)
    client = authenticate_client(app)
    response = client.post(
        "/api/uploads",
        data=b"x" * 200,
        content_type="application/octet-stream",
    )
    assert response.status_code == 413
    payload = response.get_json()
    assert payload["ok"] is False
    assert payload["error"]["code"] == "PAYLOAD_TOO_LARGE"
    assert "请求大小" in payload["error"]["message"]


def test_per_file_image_limit_returns_413(app_factory):
    app = app_factory(MAX_IMAGE_BYTES=20)
    client = authenticate_client(app)
    response = client.post(
        "/api/uploads",
        data={"image": (io.BytesIO(_png()), "too-large.png")},
        content_type="multipart/form-data",
    )
    assert response.status_code == 413
    payload = response.get_json()
    assert payload["ok"] is False
    assert payload["error"]["code"] == "FILE_TOO_LARGE"


def test_normal_upload_stays_accepted(app_factory):
    app = app_factory()
    client = authenticate_client(app)
    response = client.post(
        "/api/uploads",
        data={"image": (io.BytesIO(_png()), "normal.png")},
        content_type="multipart/form-data",
    )
    assert_ok(response, expected_status=201)
    assert response.get_json()["data"]["kind"] == "image"
