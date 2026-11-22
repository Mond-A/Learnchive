"""Document extraction tests, including DOC failures and encrypted PDFs."""

from __future__ import annotations

import io
import sys
import tempfile
import threading
import time
from pathlib import Path

import pytest
from docx import Document
from pypdf import PdfWriter

from backend.services import documents
from backend.services.documents import DocumentParseError, extract_document_text

OLE_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"


def _docx_bytes() -> bytes:
    document = Document()
    document.add_paragraph("中文 DOCX 内容")
    document.add_paragraph("English paragraph")
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def _pdf_bytes() -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    page = writer.pages[0]
    from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        }
    )
    page[NameObject("/Resources")] = DictionaryObject(
        {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})}
    )
    stream = DecodedStreamObject()
    stream.set_data(b"BT /F1 12 Tf 20 100 Td (PDF text) Tj ET")
    page[NameObject("/Contents")] = writer._add_object(stream)
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def _encrypted_pdf_bytes() -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.encrypt("secret")
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def test_docx_and_pdf_extract_text():
    docx_text, _pages, docx_mime = extract_document_text("notes.docx", _docx_bytes())
    assert "中文 DOCX 内容" in docx_text
    assert "English paragraph" in docx_text
    assert docx_mime.endswith("wordprocessingml.document")

    pdf_text, pages, pdf_mime = extract_document_text("notes.pdf", _pdf_bytes())
    assert "PDF text" in pdf_text
    assert pages == 1
    assert pdf_mime == "application/pdf"


def test_encrypted_pdf_is_rejected():
    with pytest.raises(DocumentParseError, match="加密"):
        extract_document_text("secret.pdf", _encrypted_pdf_bytes())


def test_doc_without_system_parser_is_rejected(monkeypatch):
    monkeypatch.setattr(documents.shutil, "which", lambda _name: None)
    with pytest.raises(DocumentParseError, match="antiword"):
        extract_document_text("old.doc", OLE_MAGIC + b"body")


def test_doc_parser_timeout_is_a_parse_error(monkeypatch):
    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/usr/bin/antiword")

    def timeout(*_args, **_kwargs):
        raise DocumentParseError("DOC 解析超时或解析工具不可用")

    monkeypatch.setattr(documents, "_run_bounded_command", timeout)
    with pytest.raises(DocumentParseError, match="超时"):
        extract_document_text("old.doc", OLE_MAGIC + b"body")


def test_doc_parser_success(monkeypatch):
    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/usr/bin/antiword")

    monkeypatch.setattr(
        documents,
        "_run_bounded_command",
        lambda *_args, **_kwargs: (0, "DOC 文本".encode("utf-8"), b""),
    )
    text, pages, mime = extract_document_text("old.doc", OLE_MAGIC + b"body")
    assert text == "DOC 文本"
    assert pages == 1
    assert mime == "application/msword"


def test_doc_parser_oserror_is_a_parse_error(monkeypatch):
    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/usr/bin/antiword")

    def fail(*_args, **_kwargs):
        raise DocumentParseError("DOC 解析工具不可用")

    monkeypatch.setattr(documents, "_run_bounded_command", fail)
    with pytest.raises(DocumentParseError, match="解析工具不可用"):
        extract_document_text("old.doc", OLE_MAGIC + b"body")


def test_doc_parser_rejects_oversized_output(monkeypatch):
    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/usr/bin/antiword")

    def too_large(*_args, **_kwargs):
        raise DocumentParseError("DOC 解析结果过大，拒绝处理")

    monkeypatch.setattr(documents, "_run_bounded_command", too_large)
    with pytest.raises(DocumentParseError, match="结果过大"):
        extract_document_text("old.doc", OLE_MAGIC + b"body")


def _python_command(code: str) -> list[str]:
    return [sys.executable, "-c", code]


def test_bounded_runner_accepts_stdout_exactly_at_limit():
    code = "import sys; sys.stdout.buffer.write(b'x' * 32); sys.stdout.flush()"
    returncode, stdout, stderr = documents._run_bounded_command(
        _python_command(code),
        timeout=5,
        stdout_limit=32,
        stderr_limit=64,
    )
    assert returncode == 0
    assert stdout == b"x" * 32
    assert stderr == b""


def test_bounded_runner_rejects_stdout_over_limit_and_reaps(tmp_path):
    marker = tmp_path / "stdout-marker.txt"
    code = (
        "import sys, time\n"
        "from pathlib import Path\n"
        f"p = Path({str(marker)!r})\n"
        "p.write_text('started')\n"
        "sys.stdout.buffer.write(b'x' * 100000)\n"
        "sys.stdout.flush()\n"
        "time.sleep(0.5)\n"
        "p.write_text('finished')\n"
    )
    with pytest.raises(DocumentParseError, match="结果过大"):
        documents._run_bounded_command(
            _python_command(code),
            timeout=5,
            stdout_limit=32,
            stderr_limit=64,
        )
    time.sleep(0.7)
    assert marker.read_text() == "started"


def test_bounded_runner_rejects_stderr_over_limit():
    code = "import sys; sys.stderr.buffer.write(b'y' * 100000); sys.stderr.flush()"
    with pytest.raises(DocumentParseError, match="错误输出过大"):
        documents._run_bounded_command(
            _python_command(code),
            timeout=5,
            stdout_limit=64,
            stderr_limit=32,
        )


def test_bounded_runner_handles_large_stdout_and_stderr_without_deadlock():
    code = (
        "import sys\n"
        "sys.stdout.buffer.write(b'x' * 100000)\n"
        "sys.stderr.buffer.write(b'y' * 100000)\n"
        "sys.stdout.flush(); sys.stderr.flush()\n"
    )
    with pytest.raises(DocumentParseError):
        documents._run_bounded_command(
            _python_command(code),
            timeout=5,
            stdout_limit=64,
            stderr_limit=64,
        )


def test_bounded_runner_timeout_reaps_child(tmp_path):
    marker = tmp_path / "timeout-marker.txt"
    code = (
        "import time\n"
        "from pathlib import Path\n"
        f"p = Path({str(marker)!r})\n"
        "p.write_text('started')\n"
        "while True:\n"
        "    with p.open('a') as f:\n"
        "        f.write('tick\\n')\n"
        "    time.sleep(0.05)\n"
    )
    result = {}

    def run():
        try:
            documents._run_bounded_command(
                _python_command(code),
                timeout=2.0,
                stdout_limit=64,
                stderr_limit=64,
            )
        except DocumentParseError as exc:
            result["error"] = str(exc)

    worker = threading.Thread(target=run, daemon=True)
    worker.start()
    deadline = time.monotonic() + 2.2
    while not marker.exists() and time.monotonic() < deadline:
        time.sleep(0.01)
    assert marker.exists()
    worker.join(timeout=4)
    assert not worker.is_alive()
    assert "超时" in result.get("error", "")
    before = marker.read_text()
    time.sleep(0.3)
    assert marker.read_text() == before


def test_bounded_runner_returns_nonzero_exit():
    code = "import sys; sys.stderr.write('bad'); raise SystemExit(3)"
    returncode, stdout, stderr = documents._run_bounded_command(
        _python_command(code),
        timeout=5,
        stdout_limit=64,
        stderr_limit=64,
    )
    assert returncode == 3
    assert stdout == b""
    assert b"bad" in stderr


def test_doc_text_cleans_temporary_input(monkeypatch):
    created = []
    original = tempfile.NamedTemporaryFile
    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/usr/bin/antiword")
    monkeypatch.setattr(
        documents,
        "_run_bounded_command",
        lambda *_args, **_kwargs: (0, b"DOC text", b""),
    )

    def tracking_tempfile(*args, **kwargs):
        handle = original(*args, **kwargs)
        created.append(Path(handle.name))
        return handle

    monkeypatch.setattr(documents.tempfile, "NamedTemporaryFile", tracking_tempfile)
    text, _pages, _mime = extract_document_text("old.doc", OLE_MAGIC + b"body")
    assert text == "DOC text"
    assert created
    assert all(not path.exists() for path in created)

class _TrackingTempFile:
    def __init__(self, raw, created, fail_write=False):
        self._raw = raw
        self.name = raw.name
        self._fail_write = fail_write
        created.append(Path(self.name))

    def write(self, value):
        if self._fail_write:
            raise OSError("injected write failure")
        return self._raw.write(value)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        self._raw.close()
        return False


def _track_tempfiles(monkeypatch, created, *, fail_write=False):
    original = tempfile.NamedTemporaryFile

    def factory(*args, **kwargs):
        return _TrackingTempFile(original(*args, **kwargs), created, fail_write)

    monkeypatch.setattr(documents.tempfile, "NamedTemporaryFile", factory)


def test_doc_text_cleans_temp_after_write_failure(monkeypatch):
    created = []
    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/usr/bin/antiword")
    _track_tempfiles(monkeypatch, created, fail_write=True)
    with pytest.raises(OSError, match="injected write failure"):
        extract_document_text("old.doc", OLE_MAGIC + b"body")
    assert created
    assert all(not path.exists() for path in created)


def test_doc_text_cleans_temp_after_popen_failure(monkeypatch):
    created = []
    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/no/such/doc-tool")
    _track_tempfiles(monkeypatch, created)
    with pytest.raises(DocumentParseError, match="解析工具不可用"):
        extract_document_text("old.doc", OLE_MAGIC + b"body")
    assert created
    assert all(not path.exists() for path in created)


def test_doc_text_cleans_temp_after_timeout(monkeypatch):
    created = []
    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/usr/bin/antiword")
    _track_tempfiles(monkeypatch, created)
    monkeypatch.setattr(
        documents,
        "_run_bounded_command",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(
            DocumentParseError("DOC 解析超时")
        ),
    )
    with pytest.raises(DocumentParseError, match="超时"):
        extract_document_text("old.doc", OLE_MAGIC + b"body")
    assert created
    assert all(not path.exists() for path in created)


def test_doc_text_cleans_temp_after_stdout_limit(monkeypatch):
    created = []
    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/usr/bin/antiword")
    _track_tempfiles(monkeypatch, created)
    monkeypatch.setattr(
        documents,
        "_run_bounded_command",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(
            DocumentParseError("DOC 解析结果过大")
        ),
    )
    with pytest.raises(DocumentParseError, match="结果过大"):
        extract_document_text("old.doc", OLE_MAGIC + b"body")
    assert created
    assert all(not path.exists() for path in created)


def test_doc_text_cleans_temp_after_stderr_limit(monkeypatch):
    created = []
    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/usr/bin/antiword")
    _track_tempfiles(monkeypatch, created)
    monkeypatch.setattr(
        documents,
        "_run_bounded_command",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(
            DocumentParseError("DOC 解析错误输出过大")
        ),
    )
    with pytest.raises(DocumentParseError, match="错误输出过大"):
        extract_document_text("old.doc", OLE_MAGIC + b"body")
    assert created
    assert all(not path.exists() for path in created)


def test_doc_text_cleans_temp_after_nonzero_exit(monkeypatch):
    created = []
    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/usr/bin/antiword")
    _track_tempfiles(monkeypatch, created)
    monkeypatch.setattr(
        documents,
        "_run_bounded_command",
        lambda *_args, **_kwargs: (1, b"", b"bad"),
    )
    with pytest.raises(DocumentParseError, match="损坏"):
        extract_document_text("old.doc", OLE_MAGIC + b"body")
    assert created
    assert all(not path.exists() for path in created)


def test_doc_text_does_not_reference_missing_temp_path(monkeypatch):
    def fail_create(*_args, **_kwargs):
        raise OSError("cannot create temporary file")

    monkeypatch.setattr(documents.shutil, "which", lambda _name: "/usr/bin/antiword")
    monkeypatch.setattr(documents.tempfile, "NamedTemporaryFile", fail_create)
    with pytest.raises(OSError, match="cannot create temporary file"):
        extract_document_text("old.doc", OLE_MAGIC + b"body")
