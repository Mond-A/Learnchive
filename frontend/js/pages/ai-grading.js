import { api } from "../api.js";
import { icon, refreshIcons } from "../components/icons.js";
import { openExamAnalysis } from "../components/exam-analysis.js";
import { aiBanner, aiModeBadge, aiResultFooter } from "../components/ai-display.js";
import { showToast, toastError } from "../components/toast.js";
import { refreshCurrent } from "../router.js";
import { getMeta } from "../services/store.js";
import {
  emptyState,
  escapeHTML,
  formatDate,
  pageKicker,
} from "../ui.js";

let pageRoot = null;
let completedTasks = [];
let history = [];
let currentSession = null;
let currentAI = null;
let controller = null;

function pageMarkup() {
  const ai = getMeta()?.ai;
  const taskOptions = completedTasks.length
    ? completedTasks
        .map(
          (task) =>
            `<option value="${task.id}">${escapeHTML(task.title)} · ${escapeHTML(
              task.subject
            )}${task.completed_at ? ` · ${formatDate(task.completed_at.slice(0, 10))}` : ""}</option>`
        )
        .join("")
    : "";
  return `<div class="page-shell grading-page">
    <header class="page-header">
      <div class="page-heading">
        ${pageKicker("AI 批阅")}
        <h1>把完成的作业交给 AI 初批</h1>
        <p class="page-subtitle">从已完成的作业开始，核对得分点、遗漏点和修改建议；你确认后，错题会进入现有错题本。</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" data-exam-analysis>${icon("scan-line")}<span>试卷分析</span></button>
        <a class="btn btn-secondary" href="#/errors">${icon("clipboard-list")}<span>进入错题本</span></a>
      </div>
    </header>

    <div class="grading-status-bar">
      <div class="grading-status-copy">
        ${ai ? aiModeBadge(ai, { small: true }) : ""}
        <span>AI 负责给反馈，最终评分和错题归类仍建议对照参考答案核对。</span>
      </div>
      <span class="grading-status-count">${completedTasks.length} 份已完成作业</span>
    </div>

    <div class="grading-layout">
      <section class="card grading-editor">
        <div class="card-header grading-card-head">
          <div>
            <h2 class="card-title">${icon("clipboard-check")} 批阅作业</h2>
            <p class="muted-note">可关联一份已完成作业，也可以直接输入题目和答案。</p>
          </div>
          <span class="grading-step-pill">01 / 02</span>
        </div>
        <form id="grading-form" class="grading-form">
          <label class="field">
            <span class="field-label">关联已完成作业</span>
            <select class="input" id="grading-task" ${completedTasks.length ? "" : "disabled"}>
              <option value="">不关联任务，直接批阅</option>
              ${taskOptions}
            </select>
            <small class="field-hint" id="grading-task-hint">${
              completedTasks.length
                ? "选择作业后会带入学科和题目草稿。只显示状态为“已完成”的任务。"
                : "还没有已完成的作业，可以直接在下方填写；完成后可在任务与计划中标记。"
            }</small>
          </label>

          <div class="form-grid form-grid-2 grading-form-row">
            <label class="field">
              <span class="field-label">学科</span>
              <input class="input" id="grading-subject" maxlength="30" placeholder="例如：数学" value="综合">
            </label>
            <label class="field">
              <span class="field-label">满分</span>
              <input class="input" id="grading-max-score" type="number" min="1" max="1000" step="0.5" value="100">
            </label>
          </div>

          <label class="field">
            <span class="field-label">题目 *</span>
            <textarea class="input textarea" id="grading-question" rows="3" maxlength="10000" required placeholder="粘贴题目，或选择一份已完成作业自动带入"></textarea>
          </label>
          <label class="field">
            <span class="field-label">参考答案 *</span>
            <textarea class="input textarea" id="grading-reference" rows="4" maxlength="10000" required placeholder="粘贴参考答案或评分要点"></textarea>
          </label>
          <label class="field">
            <span class="field-label">学生作答</span>
            <textarea class="input textarea" id="grading-student" rows="4" maxlength="10000" placeholder="粘贴这次完成的答案"></textarea>
          </label>

          <div class="grading-switch-row">
            <label class="grading-switch" for="grading-add-errors">
              <input class="micl-switch" type="checkbox" role="switch" id="grading-add-errors" checked>
              <span><strong>批阅后同步到错题本</strong><small>打开时，本次批阅会直接作为一道错题记录；关闭后仍可在结果中手动加入。</small></span>
            </label>
            <a class="text-link grading-error-link" href="#/errors">${icon("arrow-up-right")} 去错题本</a>
          </div>

          <div class="form-actions grading-form-actions">
            <button class="btn btn-primary" type="submit" data-grading-submit>${icon("sparkles")}<span>开始 AI 批阅</span></button>
            <button class="btn btn-secondary" type="button" data-grading-reset>${icon("rotate-ccw")}<span>清空</span></button>
            <span class="form-status" id="grading-form-status" role="status"></span>
          </div>
        </form>
      </section>

      <aside class="grading-side">
        <section class="card grading-guide">
          <div class="card-header">
            <h2 class="card-title">${icon("list-checks")} 批阅流程</h2>
          </div>
          <ol class="grading-steps">
            <li><span>1</span><div><strong>选择已完成作业</strong><p>从任务与计划中找到本次作业，自动带入学科和题目。</p></div></li>
            <li><span>2</span><div><strong>核对得分点</strong><p>重点看遗漏点和修改建议，不把 AI 分数当成最终成绩。</p></div></li>
            <li><span>3</span><div><strong>进入错题本</strong><p>确认后把错题加入现有错题复习，继续安排回顾。</p></div></li>
          </ol>
        </section>

        <section class="card grading-history-card">
          <div class="card-header grading-history-head">
            <h2 class="card-title">${icon("history")} 最近批阅</h2>
            <span class="grading-history-count">${history.length}</span>
          </div>
          <div id="grading-history-list" class="grading-history-list"></div>
        </section>
      </aside>
    </div>

    <section id="grading-result" class="card grading-result-card" hidden aria-live="polite"></section>
  </div>`;
}

function historyMarkup() {
  if (!history.length) {
    return `<p class="grading-empty">还没有批阅记录。完成第一份作业后，这里会保留最近的反馈。</p>`;
  }
  return history
    .slice(0, 8)
    .map((session) => {
      const result = session.result || {};
      const percentage = result.max_score
        ? Math.round(((result.score || 0) / result.max_score) * 100)
        : 0;
      return `<button type="button" class="grading-history-item" data-history-id="${session.id}">
        <span class="grading-history-score">${escapeHTML(String(result.score ?? session.score ?? 0))}<small>/${escapeHTML(String(result.max_score ?? session.max_score ?? 100))}</small></span>
        <span class="grading-history-copy"><strong>${escapeHTML(session.task_title || session.subject)}</strong><small>${escapeHTML(session.subject)} · ${formatDate(session.created_at?.slice(0, 10) || session.created_at)} · ${percentage}% 得分率</small></span>
        ${session.error_id ? `<span class="grading-history-badge">${icon("check")} 已入错题</span>` : ""}
      </button>`;
    })
    .join("");
}

function fillFromTask(taskId) {
  const task = completedTasks.find((item) => String(item.id) === String(taskId));
  const hint = pageRoot?.querySelector("#grading-task-hint");
  if (!task) {
    if (hint) hint.textContent = "当前为自由批阅模式，不会关联任务。";
    return;
  }
  pageRoot.querySelector("#grading-subject").value = task.subject || "综合";
  const question = task.description?.trim() || task.title || "";
  const questionInput = pageRoot.querySelector("#grading-question");
  if (questionInput && !questionInput.value.trim()) questionInput.value = question;
  if (hint) hint.textContent = `已带入「${task.title}」，可以继续补充题目和参考答案。`;
}

function resetForm() {
  const form = pageRoot?.querySelector("#grading-form");
  if (!form) return;
  form.reset();
  pageRoot.querySelector("#grading-task").value = "";
  pageRoot.querySelector("#grading-subject").value = "综合";
  pageRoot.querySelector("#grading-max-score").value = "100";
  pageRoot.querySelector("#grading-add-errors").checked = true;
  pageRoot.querySelector("#grading-task-hint").textContent = completedTasks.length
    ? "选择作业后会带入学科和题目草稿。只显示状态为“已完成”的任务。"
    : "还没有已完成的作业，可以直接在下方填写；完成后可在任务与计划中标记。";
  pageRoot.querySelector("#grading-form-status").textContent = "";
  const result = pageRoot.querySelector("#grading-result");
  result.hidden = true;
  result.innerHTML = "";
  currentSession = null;
}

function resultMarkup(result, session, ai = currentAI) {
  const maxScore = Number(result.max_score || session?.max_score || 100);
  const score = Number(result.score || 0);
  const percentage = maxScore ? Math.round((score / maxScore) * 100) : 0;
  const errorId = session?.error_id;
  const matched = result.matched_points || [];
  const missing = result.missing_points || [];
  const improvements = result.improvement || [];
  const deductions = result.deductions || [];
  return `<div class="ai-result-content grading-result-content">
    ${ai ? aiBanner(ai) : ""}
    <div class="grading-score-row">
      <div class="score-orb grading-orb"><strong>${escapeHTML(String(score))}</strong><span>/ ${escapeHTML(String(maxScore))}</span></div>
      <div class="grading-score-copy">
        <span class="overall-level">${escapeHTML(result.level || "初步反馈")}</span>
        <h2>${percentage}% 得分率</h2>
        <p>${escapeHTML(result.comment || "AI 已完成初步批阅，请对照参考答案核对。")}</p>
        <span class="muted-note">置信度：${
          { high: "较高", medium: "中等", low: "低" }[result.confidence] || result.confidence || "低"
        } · 仅供学习反馈</span>
      </div>
      <div class="grading-result-actions">
        ${
          errorId
            ? `<a class="btn btn-secondary" href="#/errors">${icon("clipboard-check")}<span>已加入错题本，去查看</span></a>`
            : `<button class="btn btn-primary" type="button" data-add-grading-error>${icon("plus")}<span>加入错题本</span></button>`
        }
        <span class="grading-sync-note">${errorId ? "这道题已在错题本中" : "确认后会进入现有错题复习"}</span>
      </div>
    </div>
    <div class="points-columns">
      <div class="points-card is-hit"><h4>${icon("check-circle-2")} 可能命中</h4>
        ${
          matched.length
            ? `<ul>${matched
                .map(
                  (item) =>
                    `<li><strong>${escapeHTML(item.point || "")}</strong><p>${escapeHTML(item.evidence || "")}</p></li>`
                )
                .join("")}</ul>`
            : '<p class="muted-note">没有识别到明确命中的得分点。</p>'
        }
      </div>
      <div class="points-card is-missing"><h4>${icon("circle-alert")} 可能遗漏</h4>
        ${
          missing.length
            ? `<ul>${missing
                .map(
                  (item) =>
                    `<li><strong>${escapeHTML(item.point || "")}</strong><p>${escapeHTML(item.suggestion || "")}</p></li>`
                )
                .join("")}</ul>`
            : '<p class="muted-note">没有发现明确的遗漏点。</p>'
        }
      </div>
    </div>
    ${
      deductions.length
        ? `<div class="essay-section"><h3>扣分参考</h3><ul class="bullet-list">${deductions
            .map(
              (item) =>
                `<li>${icon("minus")} ${escapeHTML(item.reason || "未说明原因")}${item.points ? ` · ${escapeHTML(String(item.points))} 分` : ""}</li>`
            )
            .join("")}</ul></div>`
        : ""
    }
    ${
      improvements.length
        ? `<div class="essay-section"><h3>下一次可以这样改</h3><ul class="bullet-list">${improvements
            .map((item) => `<li>${icon("arrow-right")} ${escapeHTML(item)}</li>`)
            .join("")}</ul></div>`
        : ""
    }
    ${ai ? aiResultFooter(ai, { warnings: result.warnings }) : ""}
    <div class="grading-result-footer">
      <span>${icon("shield-check")} 批阅结果需人工核对</span>
      <a class="text-link" href="#/errors">打开错题本 ${icon("arrow-right")}</a>
    </div>
  </div>`;
}

function showResult(result, session, ai = currentAI) {
  const root = pageRoot?.querySelector("#grading-result");
  if (!root) return;
  currentSession = session;
  root.hidden = false;
  root.innerHTML = resultMarkup(result, session, ai);
  root.scrollIntoView({ behavior: "smooth", block: "nearest" });
  refreshIcons(root);
  root.querySelector("[data-add-grading-error]")?.addEventListener("click", addErrorForCurrent);
}

async function addErrorForCurrent() {
  if (!currentSession) return;
  const button = pageRoot?.querySelector("[data-add-grading-error]");
  if (button) button.disabled = true;
  try {
    const response = await api.post(`/ai-grading/${currentSession.id}/error`, {});
    currentSession = { ...currentSession, error_id: response.data.id };
    history = history.map((item) =>
      item.id === currentSession.id ? { ...item, error_id: response.data.id } : item
    );
    renderHistory();
    showResult(currentSession.result, currentSession);
    showToast("错题已加入错题本");
  } catch (error) {
    toastError(error);
    if (button) button.disabled = false;
  }
}

function renderHistory() {
  const node = pageRoot?.querySelector("#grading-history-list");
  if (node) {
    node.innerHTML = historyMarkup();
    node.querySelectorAll("[data-history-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const session = history.find((item) => String(item.id) === button.dataset.historyId);
        if (!session) return;
        fillSession(session);
        showResult(session.result || {}, session, null);
      });
    });
    refreshIcons(node);
  }
  const count = pageRoot?.querySelector(".grading-history-count");
  if (count) count.textContent = String(history.length);
}

function fillSession(session) {
  pageRoot.querySelector("#grading-subject").value = session.subject || "综合";
  pageRoot.querySelector("#grading-question").value = session.question || "";
  pageRoot.querySelector("#grading-reference").value = session.reference_answer || "";
  pageRoot.querySelector("#grading-student").value = session.student_answer || "";
  pageRoot.querySelector("#grading-max-score").value = String(session.max_score || 100);
  pageRoot.querySelector("#grading-task").value = session.task_id ? String(session.task_id) : "";
}

async function submitGrade(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("[data-grading-submit]");
  const status = form.querySelector("#grading-form-status");
  const question = form.querySelector("#grading-question").value.trim();
  const reference = form.querySelector("#grading-reference").value.trim();
  const student = form.querySelector("#grading-student").value.trim();
  const subject = form.querySelector("#grading-subject").value.trim() || "综合";
  const taskValue = form.querySelector("#grading-task").value;
  const maxScore = Number(form.querySelector("#grading-max-score").value || 100);
  if (!question || !reference) {
    status.textContent = "请先填写题目和参考答案";
    status.classList.add("is-error");
    return;
  }
  status.classList.remove("is-error");
  status.textContent = "正在分析得分点…";
  button.disabled = true;
  const original = button.innerHTML;
  button.innerHTML = `<span class="spinner"></span><span>AI 批阅中…</span>`;
  try {
    const response = await api.post(
      "/ai-grading/grade",
      {
        task_id: taskValue ? Number(taskValue) : null,
        subject,
        question,
        reference_answer: reference,
        student_answer: student,
        max_score: maxScore,
        add_to_errors: form.querySelector("#grading-add-errors").checked,
      },
      { timeout: 120000 }
    );
    const session = response.data.session;
    currentAI = response.ai;
    status.textContent = response.message || "批阅完成";
    showResult(session.result, session, response.ai);
    await loadHistory();
  } catch (error) {
    status.textContent = error.message || "批阅失败，请稍后重试";
    status.classList.add("is-error");
    toastError(error);
  } finally {
    button.disabled = false;
    button.innerHTML = original;
    refreshIcons(button);
  }
}

async function loadHistory() {
  try {
    const response = await api.get("/ai-grading/history", { limit: 20 });
    history = response.data.sessions || [];
    renderHistory();
  } catch {
    history = [];
    renderHistory();
  }
}

function bindPage() {
  pageRoot.querySelector("#grading-task")?.addEventListener("change", (event) => {
    fillFromTask(event.target.value);
  });
  pageRoot.querySelector("[data-exam-analysis]")?.addEventListener("click", () => {
    openExamAnalysis({
      onSaved: () => refreshCurrent({ preserveScroll: true }),
    });
  });
  pageRoot.querySelector("#grading-form")?.addEventListener("submit", submitGrade);
  pageRoot.querySelector("[data-grading-reset]")?.addEventListener("click", resetForm);
}

async function init() {
  const [tasksResponse, historyResponse] = await Promise.allSettled([
    api.get("/tasks", { status: "completed", limit: 100 }),
    api.get("/ai-grading/history", { limit: 20 }),
  ]);
  completedTasks = tasksResponse.status === "fulfilled" ? tasksResponse.value.data.tasks || [] : [];
  history = historyResponse.status === "fulfilled" ? historyResponse.value.data.sessions || [] : [];
  pageRoot.innerHTML = pageMarkup();
  refreshIcons(pageRoot);
  bindPage();
  renderHistory();
}

export default {
  title: "AI 批阅",
  async render(container) {
    pageRoot = container;
    controller?.abort();
    controller = new AbortController();
    currentSession = null;
    currentAI = null;
    try {
      await init();
    } catch (error) {
      toastError(error);
      container.innerHTML = emptyState({
        iconName: "triangle-alert",
        title: "AI 批阅暂时没有加载成功",
        description: error.message || "请确认服务正常后重试。",
        action: `<a class="btn btn-secondary" href="#/planner">去任务与计划</a>`,
      });
      refreshIcons(container);
    }
  },
  cleanup() {
    controller?.abort();
    controller = null;
    pageRoot = null;
    currentSession = null;
    currentAI = null;
  },
};
