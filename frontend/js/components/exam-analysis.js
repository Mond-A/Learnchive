/** Two-step exam analysis modal: upload/analyze, then edit and save. */

import { api } from "../api.js";
import { createFileUploader } from "./file-uploader.js";
import { icon, refreshIcons } from "./icons.js";
import { openModal } from "./modal.js";
import { showToast, toastError } from "./toast.js";
import { escapeHTML } from "../ui.js";

const SUBJECTS = ["语文", "数学", "英语", "物理", "化学", "生物", "历史", "地理", "政治", "综合"];

export function openExamAnalysis({ onSaved = () => {} } = {}) {
  let paperUploader;
  let answerUploader;
  let draft = null;
  let busy = false;
  const today = new Date().toISOString().slice(0, 10);

  const body = document.createElement("div");
  body.className = "exam-analysis";
  body.innerHTML = `
    <form class="exam-setup form-stack" id="exam-setup">
      <div class="form-grid">
        <label class="field"><span class="field-label">考试名称 *</span>
          <input class="input" name="title" required maxlength="120" placeholder="例如：期中数学考试">
        </label>
        <label class="field"><span class="field-label">学科 *</span>
          <select class="input" name="subject" required>${SUBJECTS.map((s) => `<option>${s}</option>`).join("")}</select>
        </label>
        <label class="field"><span class="field-label">考试日期</span>
          <input class="input" type="date" name="exam_date" value="${today}">
        </label>
        <label class="field"><span class="field-label">分析模式</span>
          <select class="input" name="mode">
            <option value="combined">题卡合一：题目与作答在同一材料</option>
            <option value="separate">题卡分离：试卷与答题卡分别上传</option>
          </select>
        </label>
      </div>
      <div class="exam-upload-grid">
        <div><h3>试卷 / 题目材料 *</h3><div data-paper-uploader></div></div>
        <div data-answer-wrap hidden><h3>答题卡 *</h3><div data-answer-uploader></div></div>
      </div>
      <div class="form-grid">
        <label class="field"><span class="field-label">得分（可选）</span>
          <input class="input" type="number" name="score" min="0" step="0.5" placeholder="例如 86">
        </label>
        <label class="field"><span class="field-label">满分</span>
          <input class="input" type="number" name="max_score" min="1" step="0.5" value="100">
        </label>
        <label class="field field-span-2 checkbox-field">
          <input type="checkbox" name="record_grade"> 将本次成绩加入成绩分析
        </label>
      </div>
      <p class="field-hint">AI 只做识别与辅助分析，结果需要你核对。上传前请确认材料清晰、题号完整。</p>
      <div class="form-actions">
        <button class="btn btn-primary" type="submit" data-analyze>${icon("scan-line")}<span>开始分析</span></button>
        <span class="form-caption" data-status></span>
      </div>
    </form>
    <div class="exam-draft" hidden></div>
  `;
  const modal = openModal({
    title: "试卷分析",
    subtitle: "上传试卷，识别错题并选择是否加入错题本和成绩分析",
    body,
    size: "lg",
  });
  const form = body.querySelector("#exam-setup");
  const answerWrap = body.querySelector("[data-answer-wrap]");
  const draftArea = body.querySelector(".exam-draft");
  const status = body.querySelector("[data-status]");

  paperUploader = createFileUploader({
    label: "上传试卷图片或文档",
    hint: "JPG / PNG / WebP / PDF / DOC / DOCX，最多 9 个",
  });
  body.querySelector("[data-paper-uploader]").appendChild(paperUploader.element);
  answerUploader = createFileUploader({
    label: "上传答题卡",
    hint: "题卡分离模式使用，最多 9 个",
  });
  body.querySelector("[data-answer-uploader]").appendChild(answerUploader.element);

  form.elements.mode.addEventListener("change", () => {
    answerWrap.hidden = form.elements.mode.value !== "separate";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    const paperFiles = paperUploader.getFiles().map((file) => file.url);
    const answerFiles = answerUploader.getFiles().map((file) => file.url);
    if (!paperFiles.length) return toastError(new Error("请先上传试卷材料"));
    if (form.elements.mode.value === "separate" && !answerFiles.length) {
      return toastError(new Error("题卡分离模式请上传答题卡"));
    }
    if (paperFiles.length + answerFiles.length > 9) {
      return toastError(new Error("试卷与答题卡合计最多 9 个文件"));
    }
    busy = true;
    const button = form.querySelector("[data-analyze]");
    button.disabled = true;
    status.textContent = "正在识别并分析，可能需要几十秒…";
    try {
      const response = await api.post("/exams/analyze", {
        title: form.elements.title.value.trim(),
        subject: form.elements.subject.value,
        exam_date: form.elements.exam_date.value,
        mode: form.elements.mode.value,
        paper_files: paperFiles,
        answer_files: answerFiles,
      });
      draft = {
        ...response.data,
        score: form.elements.score.value,
        max_score: form.elements.max_score.value,
        record_grade: form.elements.record_grade.checked,
      };
      renderDraft();
      showToast("识别完成，请核对后保存");
    } catch (error) {
      status.textContent = error.message || "分析失败";
      toastError(error);
    } finally {
      busy = false;
      button.disabled = false;
    }
  });

  function renderDraft() {
    if (!draft) return;
    form.hidden = true;
    draftArea.hidden = false;
    draftArea.innerHTML = `
      <div class="exam-draft-head">
        <div><h3>核对识别结果</h3><p>${draft.questions.length} 道题 · ${escapeHTML(draft.title)} · ${escapeHTML(draft.subject)}</p></div>
        <button type="button" class="btn btn-secondary btn-sm" data-back>${icon("arrow-left")} 重新分析</button>
      </div>
      ${draft.warnings?.length ? `<div class="inline-warning">${draft.warnings.map((w) => `<p>${escapeHTML(w)}</p>`).join("")}</div>` : ""}
      <div class="exam-question-editor">
        ${draft.questions.map((q, index) => questionEditor(q, index)).join("")}
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-primary" data-save>${icon("save")} 保存并关联</button>
        <span class="form-caption">默认只保存勾选的错题；未勾选的题目仍保留在试卷记录中。</span>
      </div>
    `;
    refreshIcons(draftArea);
    draftArea.querySelector("[data-back]").addEventListener("click", () => {
      draftArea.hidden = true;
      form.hidden = false;
    });
    draftArea.querySelector("[data-save]").addEventListener("click", saveDraft);
  }

  function questionEditor(question, index) {
    return `<details class="exam-question-card" ${question.is_wrong ? "open" : ""}>
      <summary><span>第 ${escapeHTML(question.question_no || String(index + 1))} 题</span>
        <span class="exam-confidence">置信度 ${Math.round((question.confidence || 0) * 100)}%${question.needs_review ? " · 需人工确认" : ""}</span>
      </summary>
      <div class="form-grid" data-question-index="${index}">
        <label class="field"><span class="field-label">题号</span><input class="input" data-field="question_no" value="${escapeHTML(question.question_no || "")}"></label>
        <label class="field checkbox-field"><input type="checkbox" data-field="is_wrong" ${question.is_wrong ? "checked" : ""}> 判定为错题</label>
        <label class="field field-span-2"><span class="field-label">题目</span><textarea class="input textarea" rows="3" data-field="question">${escapeHTML(question.question)}</textarea></label>
        <label class="field"><span class="field-label">学生作答</span><textarea class="input textarea" rows="3" data-field="student_answer">${escapeHTML(question.student_answer || "")}</textarea></label>
        <label class="field"><span class="field-label">正确答案</span><textarea class="input textarea" rows="3" data-field="correct_answer">${escapeHTML(question.correct_answer || "")}</textarea></label>
        <label class="field field-span-2"><span class="field-label">解析</span><textarea class="input textarea" rows="4" data-field="analysis">${escapeHTML(question.analysis || "")}</textarea></label>
        <label class="field field-span-2 checkbox-field"><input type="checkbox" data-field="include_in_errors" ${question.is_wrong ? "checked" : ""}> 加入错题本</label>
      </div>
    </details>`;
  }

  async function saveDraft() {
    if (busy || !draft) return;
    const cards = [...draftArea.querySelectorAll("[data-question-index]")];
    const questions = cards.map((card) => {
      const get = (name) => card.querySelector(`[data-field="${name}"]`);
      return {
        question_no: get("question_no").value.trim(),
        question: get("question").value.trim(),
        student_answer: get("student_answer").value.trim(),
        correct_answer: get("correct_answer").value.trim(),
        analysis: get("analysis").value.trim(),
        is_wrong: get("is_wrong").checked,
        include_in_errors: get("include_in_errors").checked,
        confidence: draft.questions[Number(card.dataset.questionIndex)]?.confidence || 0,
        needs_review: draft.questions[Number(card.dataset.questionIndex)]?.needs_review || false,
      };
    });
    if (!questions.some((q) => q.question)) return toastError(new Error("至少保留一道题目"));
    busy = true;
    try {
      const response = await api.post("/exams", {
        ...draft,
        score: draft.record_grade ? Number(draft.score) : null,
        max_score: Number(draft.max_score) || 100,
        questions,
      });
      showToast("试卷分析已保存");
      modal.close();
      onSaved(response.data.paper);
    } catch (error) {
      toastError(error);
    } finally {
      busy = false;
    }
  }
}
