"""Safe text extraction for supported study documents (DOCX, PDF, DOC)."""

from __future__ import annotations

import io
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

from docx import Document
from pypdf import PdfReader

ALLOWED_DOCUMENT_EXTENSIONS = {"doc", "docx", "pdf"}
MAX_DOCUMENT_PAGES = 80
MAX_EXTRACTED_CHARS = 250_000
MAX_DOCUMENT_BYTES = 20 * 1024 * 1024


class DocumentParseError(ValueError):
    """Raised when an uploaded document cannot be safely parsed."""


def _normalize_text(value: str) -> str:
    lines = [line.strip() for line in value.replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    text = "\n".join(line for line in lines if line)
    if len(text) > MAX_EXTRACTED_CHARS:
        text = text[:MAX_EXTRACTED_CHARS]
    return text.strip()


def _docx_text(raw: bytes) -> tuple[str, int]:
    try:
        document = Document(io.BytesIO(raw))
    except Exception as exc:  # python-docx raises several parser exceptions
        raise DocumentParseError("DOCX 文件损坏或无法解析") from exc
    parts: list[str] = []
    for paragraph in document.paragraphs:
        text = paragraph.text.strip()
        if text:
            parts.append(text)
    for table in document.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                parts.append(" | ".join(cells))
    text = _normalize_text("\n".join(parts))
    if not text:
        raise DocumentParseError("DOCX 中没有可提取的文本")
    return text, max(1, len(document.sections))


def _pdf_text(raw: bytes) -> tuple[str, int]:
    try:
        reader = PdfReader(io.BytesIO(raw))
    except Exception as exc:
        raise DocumentParseError("PDF 文件损坏或无法解析") from exc
    if reader.is_encrypted:
        raise DocumentParseError("PDF 已加密，暂不支持提取文本")
    if len(reader.pages) > MAX_DOCUMENT_PAGES:
        raise DocumentParseError(f"PDF 页数不能超过 {MAX_DOCUMENT_PAGES} 页")
    parts: list[str] = []
    for page in reader.pages:
        try:
            text = page.extract_text() or ""
        except Exception:
            text = ""
        if text.strip():
            parts.append(text)
    text = _normalize_text("\n".join(parts))
    if not text:
        raise DocumentParseError("PDF 中没有可提取的文本（可能是扫描版 PDF）")
    return text, len(reader.pages)


def _doc_text(raw: bytes) -> tuple[str, int]:
    tool = shutil.which("antiword") or shutil.which("catdoc")
    if not tool:
        raise DocumentParseError("服务器未安装 antiword/catdoc，无法解析旧版 DOC")
    with tempfile.NamedTemporaryFile(suffix=".doc", delete=False) as handle:
        handle.write(raw)
        temp_path = Path(handle.name)
    try:
        command = [tool, str(temp_path)]
        result = subprocess.run(
            command,
            capture_output=True,
            timeout=20,
            check=False,
        )
        if result.returncode != 0:
            raise DocumentParseError("DOC 文件损坏或无法解析")
        text = ""
        for encoding in ("utf-8", "gb18030", "latin-1"):
            try:
                text = result.stdout.decode(encoding)
                break
            except UnicodeDecodeError:
                continue
        text = _normalize_text(text)
        if not text:
            raise DocumentParseError("DOC 中没有可提取的文本")
        return text, 1
    finally:
        temp_path.unlink(missing_ok=True)


def extract_document_text(filename: str, raw: bytes) -> tuple[str, int, str]:
    """Return (text, page_count, canonical_mime) after content validation."""
    extension = Path(filename).suffix.lower().lstrip(".")
    if extension not in ALLOWED_DOCUMENT_EXTENSIONS:
        raise DocumentParseError("仅支持 DOC、DOCX、PDF 文档")
    if len(raw) > MAX_DOCUMENT_BYTES:
        raise DocumentParseError("文档不能超过 20 MB")
    if extension == "pdf":
        if not raw.startswith(b"%PDF-"):
            raise DocumentParseError("文件内容不是有效的 PDF")
        text, pages = _pdf_text(raw)
        return text, pages, "application/pdf"
    if extension == "docx":
        if not raw.startswith(b"PK"):
            raise DocumentParseError("文件内容不是有效的 DOCX")
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as archive:
                names = set(archive.namelist())
                if sum(info.file_size for info in archive.infolist()) > 100 * 1024 * 1024:
                    raise DocumentParseError("DOCX 解压后内容过大")
        except zipfile.BadZipFile as exc:
            raise DocumentParseError("DOCX 文件损坏") from exc
        if "word/document.xml" not in names:
            raise DocumentParseError("文件内容不是有效的 DOCX")
        text, pages = _docx_text(raw)
        return text, pages, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    if not raw.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        raise DocumentParseError("文件内容不是有效的 DOC")
    text, pages = _doc_text(raw)
    return text, pages, "application/msword"
