"""Image upload validation and local image loading for multimodal AI calls."""

from __future__ import annotations

import base64
import io
import os
import uuid
from pathlib import Path

from flask import current_app
from PIL import Image, ImageOps, UnidentifiedImageError

from ..db import execute, query_one
from ..services.documents import DocumentParseError, extract_document_text
from .exceptions import APIError

ALLOWED_FORMATS = {
    "JPEG": (".jpg", "image/jpeg"),
    "PNG": (".png", "image/png"),
    "WEBP": (".webp", "image/webp"),
}
MAX_IMAGE_PIXELS = 25_000_000
MAX_EDGE = 2400


def save_image_upload(file_storage, user_id: int) -> dict:
    """Validate a real image with Pillow, strip metadata and store it safely.

    The file and its ownership row are committed together after the image has
    been written. A failed registry insert removes the just-written file.
    """
    if file_storage is None or not getattr(file_storage, "filename", ""):
        raise APIError("请选择要上传的图片", code="VALIDATION_ERROR", status_code=400)

    original_name = file_storage.filename
    ext = Path(original_name).suffix.lower().lstrip(".")
    allowed_ext = current_app.config["ALLOWED_IMAGE_EXTENSIONS"]
    if ext not in allowed_ext:
        raise APIError(
            "仅支持 JPG、PNG、WebP 图片",
            code="UNSUPPORTED_FILE_TYPE",
            status_code=415,
        )

    raw = file_storage.read()
    if not raw:
        raise APIError("上传的图片为空", code="VALIDATION_ERROR", status_code=400)
    max_bytes = current_app.config["MAX_IMAGE_BYTES"]
    if len(raw) > max_bytes:
        raise APIError(
            f"图片不能超过 {max_bytes // (1024 * 1024)} MB",
            code="FILE_TOO_LARGE",
            status_code=413,
        )

    Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
    try:
        with Image.open(io.BytesIO(raw)) as probe:
            image_format = (probe.format or "").upper()
            if image_format not in ALLOWED_FORMATS:
                raise APIError(
                    "文件内容不是受支持的图片格式",
                    code="UNSUPPORTED_FILE_TYPE",
                    status_code=415,
                )
            probe.verify()

        with Image.open(io.BytesIO(raw)) as image:
            image = ImageOps.exif_transpose(image)
            if max(image.size) > MAX_EDGE:
                image.thumbnail((MAX_EDGE, MAX_EDGE), Image.Resampling.LANCZOS)
            width, height = image.size
            if image_format == "JPEG" and image.mode not in ("RGB", "L"):
                image = image.convert("RGB")
            if image_format == "PNG" and image.mode not in ("RGB", "RGBA", "L", "LA"):
                image = image.convert("RGBA")

            suffix, mime = ALLOWED_FORMATS[image_format]
            filename = f"{uuid.uuid4().hex}{suffix}"
            upload_dir = Path(current_app.config["UPLOAD_DIR"])
            upload_dir.mkdir(parents=True, exist_ok=True)
            target = upload_dir / filename
            temp = upload_dir / f".{filename}.part"
            save_kwargs = {}
            if image_format == "JPEG":
                save_kwargs = {"quality": 90, "optimize": True}
            elif image_format == "WEBP":
                save_kwargs = {"quality": 90, "method": 4}
            elif image_format == "PNG":
                save_kwargs = {"optimize": True}

            image.save(temp, format=image_format, **save_kwargs)
            os.replace(temp, target)
    except APIError:
        raise
    except (UnidentifiedImageError, OSError) as exc:
        raise APIError(
            "图片无法读取或已损坏，请更换文件后重试",
            code="INVALID_IMAGE",
            status_code=415,
        ) from exc
    except Image.DecompressionBombError as exc:
        raise APIError(
            "图片像素尺寸过大",
            code="INVALID_IMAGE",
            status_code=413,
        ) from exc

    size_bytes = target.stat().st_size
    try:
        execute(
            """
            INSERT INTO uploads
                (user_id, stored_filename, original_name, content_type, size_bytes,
                 kind, page_count, created_at)
            VALUES (?, ?, ?, ?, ?, 'image', 0, datetime('now'))
            """,
            (user_id, filename, original_name, mime, size_bytes),
        )
    except Exception:
        target.unlink(missing_ok=True)
        raise
    return {
        "filename": filename,
        "url": f"/uploads/{filename}",
        "mime_type": mime,
        "size_bytes": size_bytes,
        "width": width,
        "height": height,
        "original_name": original_name,
        "kind": "image",
    }


def save_document_upload(file_storage, user_id: int) -> dict:
    if file_storage is None or not getattr(file_storage, "filename", ""):
        raise APIError("请选择要上传的文档", code="VALIDATION_ERROR", status_code=400)
    original_name = Path(file_storage.filename).name
    extension = Path(original_name).suffix.lower().lstrip(".")
    if extension not in current_app.config["ALLOWED_DOCUMENT_EXTENSIONS"]:
        raise APIError("仅支持 DOC、DOCX、PDF 文档", code="UNSUPPORTED_FILE_TYPE", status_code=415)
    raw = file_storage.read()
    if not raw:
        raise APIError("上传的文档为空", code="VALIDATION_ERROR", status_code=400)
    max_bytes = current_app.config["MAX_DOCUMENT_BYTES"]
    if len(raw) > max_bytes:
        raise APIError(f"文档不能超过 {max_bytes // (1024 * 1024)} MB", code="FILE_TOO_LARGE", status_code=413)
    try:
        text, page_count, mime = extract_document_text(original_name, raw)
    except DocumentParseError as exc:
        raise APIError(str(exc), code="DOCUMENT_PARSE_ERROR", status_code=422) from exc
    filename = f"{uuid.uuid4().hex}.{extension}"
    upload_dir = Path(current_app.config["UPLOAD_DIR"])
    upload_dir.mkdir(parents=True, exist_ok=True)
    target = upload_dir / filename
    temp = upload_dir / f".{filename}.part"
    try:
        temp.write_bytes(raw)
        os.replace(temp, target)
        execute(
            """
            INSERT INTO uploads
                (user_id, stored_filename, original_name, content_type, size_bytes,
                 kind, extracted_text, page_count, created_at)
            VALUES (?, ?, ?, ?, ?, 'document', ?, ?, datetime('now'))
            """,
            (user_id, filename, original_name, mime, len(raw), text, page_count),
        )
    except Exception:
        target.unlink(missing_ok=True)
        temp.unlink(missing_ok=True)
        raise
    return {
        "filename": filename,
        "url": f"/uploads/{filename}",
        "mime_type": mime,
        "size_bytes": len(raw),
        "original_name": original_name,
        "kind": "document",
        "page_count": page_count,
        "text_length": len(text),
        "text_preview": text[:240],
    }


def save_upload(file_storage, user_id: int) -> dict:
    if file_storage is None or not getattr(file_storage, "filename", ""):
        raise APIError("请选择要上传的文件", code="VALIDATION_ERROR", status_code=400)
    extension = Path(file_storage.filename).suffix.lower().lstrip(".")
    if extension in current_app.config["ALLOWED_DOCUMENT_EXTENSIONS"]:
        return save_document_upload(file_storage, user_id)
    return save_image_upload(file_storage, user_id)


def resolve_uploaded_image(url_or_filename: str, user_id: int) -> Path:
    """Resolve an owned upload inside the configured directory (no SSRF)."""
    if not isinstance(url_or_filename, str) or not url_or_filename.strip():
        raise APIError("请先上传图片", code="IMAGE_REQUIRED", status_code=400)
    value = url_or_filename.strip()
    if value.startswith("http://") or value.startswith("https://"):
        raise APIError(
            "为安全起见，仅支持使用本地上传接口返回的图片地址",
            code="INVALID_IMAGE_URL",
            status_code=400,
        )
    if value.startswith("/uploads/"):
        value = value[len("/uploads/") :]
    value = Path(value).name
    if not value or Path(value).suffix.lower().lstrip(".") not in {
        "jpg",
        "jpeg",
        "png",
        "webp",
    }:
        raise APIError("图片地址无效", code="INVALID_IMAGE_URL", status_code=400)
    if not query_one(
        "SELECT 1 FROM uploads WHERE stored_filename = ? AND user_id = ?",
        (value, user_id),
    ):
        raise APIError(
            "图片不存在，请重新上传", code="IMAGE_NOT_FOUND", status_code=404
        )
    upload_dir = Path(current_app.config["UPLOAD_DIR"]).resolve()
    path = (upload_dir / value).resolve()
    if upload_dir not in path.parents or not path.is_file():
        raise APIError(
            "图片不存在，请重新上传", code="IMAGE_NOT_FOUND", status_code=404
        )
    if path.stat().st_size > current_app.config["MAX_IMAGE_BYTES"]:
        raise APIError("图片文件过大", code="FILE_TOO_LARGE", status_code=413)
    return path


def resolve_uploaded_file(url_or_filename: str, user_id: int) -> tuple[Path, dict]:
    if not isinstance(url_or_filename, str) or not url_or_filename.strip():
        raise APIError("请先上传文件", code="FILE_REQUIRED", status_code=400)
    value = url_or_filename.strip()
    if value.startswith("http://") or value.startswith("https://"):
        raise APIError("仅支持本地受管上传文件", code="INVALID_IMAGE_URL", status_code=400)
    if value.startswith("/uploads/"):
        value = value[len("/uploads/") :]
    value = Path(value).name
    extension = Path(value).suffix.lower().lstrip(".")
    allowed = current_app.config["ALLOWED_IMAGE_EXTENSIONS"] | current_app.config["ALLOWED_DOCUMENT_EXTENSIONS"]
    if not value or extension not in allowed:
        raise APIError("文件地址无效", code="INVALID_IMAGE_URL", status_code=400)
    row = query_one(
        "SELECT * FROM uploads WHERE stored_filename = ? AND user_id = ?",
        (value, user_id),
    )
    if not row:
        raise APIError("文件不存在，请重新上传", code="IMAGE_NOT_FOUND", status_code=404)
    upload_dir = Path(current_app.config["UPLOAD_DIR"]).resolve()
    path = (upload_dir / value).resolve()
    if upload_dir not in path.parents or not path.is_file():
        raise APIError("文件不存在，请重新上传", code="IMAGE_NOT_FOUND", status_code=404)
    limit = (
        current_app.config["MAX_DOCUMENT_BYTES"]
        if row["kind"] == "document"
        else current_app.config["MAX_IMAGE_BYTES"]
    )
    if path.stat().st_size > limit:
        raise APIError("文件过大", code="FILE_TOO_LARGE", status_code=413)
    return path, dict(row)


def load_uploaded_text(url_or_filename: str, user_id: int) -> str:
    path, row = resolve_uploaded_file(url_or_filename, user_id)
    if row["kind"] != "document":
        raise APIError("该文件不是文档", code="DOCUMENT_REQUIRED", status_code=400)
    text = (row.get("extracted_text") or "").strip()
    if text:
        return text
    try:
        text, page_count, _mime = extract_document_text(row["original_name"] or path.name, path.read_bytes())
    except DocumentParseError as exc:
        raise APIError(str(exc), code="DOCUMENT_PARSE_ERROR", status_code=422) from exc
    execute(
        "UPDATE uploads SET extracted_text = ?, page_count = ? WHERE id = ? AND user_id = ?",
        (text, page_count, row["id"], user_id),
    )
    return text


def load_upload_data_url(url_or_filename: str, user_id: int) -> str:
    path = resolve_uploaded_image(url_or_filename, user_id)
    extension = path.suffix.lower().lstrip(".")
    mime = {
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "png": "image/png",
        "webp": "image/webp",
    }[extension]
    encoded = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{encoded}"
