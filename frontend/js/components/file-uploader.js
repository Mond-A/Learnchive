/** Multi-file uploader for images and supported study documents. */

import { api } from "../api.js";
import { icon, refreshIcons } from "./icons.js";
import { formatFileSize } from "../ui.js";
import { showToast, toastError } from "./toast.js";

const MAX_FILES = 9;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
const MAX_TOTAL_BYTES = 100 * 1024 * 1024;
const DOCUMENT_EXTENSIONS = new Set(["pdf", "doc", "docx"]);
const ACCEPT = "image/jpeg,image/png,image/webp,.pdf,.doc,.docx";

export function createFileUploader({
  label = "上传图片或文档",
  hint = "JPG / PNG / WebP / PDF / DOC / DOCX，最多 9 个",
  maxFiles = MAX_FILES,
  onChange = () => {},
} = {}) {
  const root = document.createElement("div");
  root.className = "file-uploader";
  root.innerHTML = `
    <input type="file" accept="${ACCEPT}" multiple hidden aria-label="${label}">
    <div class="upload-dropzone" role="button" tabindex="0" aria-label="${label}">
      <div class="upload-empty">
        <span class="upload-icon">${icon("file-up")}</span>
        <strong>${label}</strong>
        <span>${hint}</span>
        <span class="upload-link">点击选择或拖拽文件到这里</span>
      </div>
      <div class="upload-busy" hidden><span class="spinner"></span><span>正在上传并解析…</span></div>
    </div>
    <div class="uploaded-file-list" hidden></div>
    <p class="field-hint upload-error" role="alert" hidden></p>
  `;
  const input = root.querySelector("input[type=file]");
  const dropzone = root.querySelector(".upload-dropzone");
  const empty = root.querySelector(".upload-empty");
  const busy = root.querySelector(".upload-busy");
  const list = root.querySelector(".uploaded-file-list");
  const errorEl = root.querySelector(".upload-error");
  let uploaded = [];
  let uploading = false;

  function setError(message) {
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }

  function render() {
    list.hidden = uploaded.length === 0;
    empty.hidden = uploaded.length > 0 || uploading;
    busy.hidden = !uploading;
    list.innerHTML = uploaded
      .map(
        (item, index) => `<div class="uploaded-file-row">
          <span class="uploaded-file-icon">${icon(item.kind === "image" ? "image" : "file-text")}</span>
          <div class="uploaded-file-copy">
            <strong>${escape(item.original_name || item.filename)}</strong>
            <span>${item.kind === "document" ? `${item.page_count || 0} 页 · ` : ""}${formatFileSize(item.size_bytes || 0)}</span>
          </div>
          <button type="button" class="icon-button" data-remove-upload="${index}" title="移除" aria-label="移除">${icon("x")}</button>
        </div>`
      )
      .join("");
    refreshIcons(root);
    onChange(uploaded);
  }

  async function choose(files) {
    const candidates = Array.from(files || []);
    if (!candidates.length || uploading) return;
    if (uploaded.length + candidates.length > maxFiles) {
      toastError(new Error(`一次最多上传 ${maxFiles} 个文件`));
      return;
    }
    let totalBytes = uploaded.reduce((sum, item) => sum + Number(item.size_bytes || 0), 0);
    for (const file of candidates) {
      const extension = (file.name.split(".").pop() || "").toLowerCase();
      const isDocument = DOCUMENT_EXTENSIONS.has(extension);
      const limit = isDocument ? MAX_DOCUMENT_BYTES : MAX_IMAGE_BYTES;
      if (file.size > limit) {
        toastError(
          new Error(`${file.name} 超过${isDocument ? "文档 20 MB" : "图片 8 MB"}限制`)
        );
        return;
      }
      totalBytes += file.size;
    }
    if (totalBytes > MAX_TOTAL_BYTES) {
      toastError(new Error("本次上传总大小超过 100 MB，请减少文件或压缩后重试"));
      return;
    }
    uploading = true;
    setError("");
    render();
    try {
      const response = await api.uploadBatch(candidates);
      uploaded = uploaded.concat(response.data.files || []);
      showToast(`已上传 ${response.data.count || candidates.length} 个文件`);
    } catch (error) {
      setError(error.message || "上传失败");
      toastError(error);
    } finally {
      uploading = false;
      input.value = "";
      render();
    }
  }

  input.addEventListener("change", () => choose(input.files));
  dropzone.addEventListener("click", () => {
    if (!uploading) input.click();
  });
  dropzone.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && !uploading) {
      event.preventDefault();
      input.click();
    }
  });
  ["dragenter", "dragover"].forEach((type) =>
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.add("is-dragover");
    })
  );
  ["dragleave", "drop"].forEach((type) =>
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.remove("is-dragover");
    })
  );
  dropzone.addEventListener("drop", (event) => choose(event.dataTransfer?.files));
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove-upload]");
    if (!button) return;
    uploaded.splice(Number(button.dataset.removeUpload), 1);
    render();
  });

  render();
  return {
    element: root,
    getFiles: () => uploaded.slice(),
  };
}

function escape(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[char]);
}
