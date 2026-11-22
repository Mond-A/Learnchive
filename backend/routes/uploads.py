"""Managed image/document upload endpoints."""

from __future__ import annotations

from pathlib import Path

from flask import Blueprint, current_app, request

from ..db import execute, get_current_user_id
from ..utils.exceptions import APIError
from ..utils.request_limits import enforce_user_limit
from ..utils.responses import success
from ..utils.uploads import save_image_upload, save_upload

bp = Blueprint("uploads", __name__)


@bp.before_request
def _limit_uploads():
    if request.method == "POST":
        enforce_user_limit(
            "uploads",
            limit=int(current_app.config["UPLOAD_RATE_USER_LIMIT"]),
            window=int(current_app.config["UPLOAD_RATE_WINDOW_SECONDS"]),
        )


@bp.post("/uploads")
def upload_image():
    file_storage = request.files.get("image") or request.files.get("file")
    result = save_image_upload(file_storage, get_current_user_id())
    return success(result, status=201, message="图片上传成功")


@bp.post("/uploads/document")
def upload_document():
    file_storage = request.files.get("file") or request.files.get("document")
    result = save_upload(file_storage, get_current_user_id())
    return success(result, status=201, message="文档上传成功")


@bp.post("/uploads/batch")
def upload_batch():
    files = request.files.getlist("files")
    if not files:
        file_storage = request.files.get("image") or request.files.get("file")
        files = [file_storage] if file_storage else []
    if not files:
        raise APIError("请选择要上传的文件", code="VALIDATION_ERROR", status_code=400)
    limit = int(current_app.config["MAX_UPLOAD_FILES"])
    if len(files) > limit:
        raise APIError(
            f"一次最多上传 {limit} 个文件",
            code="TOO_MANY_FILES",
            status_code=400,
        )
    user_id = get_current_user_id()
    uploaded = []
    try:
        for file_storage in files:
            uploaded.append(save_upload(file_storage, user_id))
    except Exception:
        for item in uploaded:
            execute(
                "DELETE FROM uploads WHERE stored_filename = ? AND user_id = ?",
                (item["filename"], user_id),
            )
            path = Path(current_app.config["UPLOAD_DIR"]) / item["filename"]
            path.unlink(missing_ok=True)
        raise
    return success(
        {"files": uploaded, "count": len(uploaded)},
        status=201,
        message="文件上传成功",
    )
