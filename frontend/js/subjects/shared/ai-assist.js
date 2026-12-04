/** Thin wrapper over the existing AI provider; deterministic tools still own results. */

import { api } from "../../api.js";

export async function aiAssist({ subject, tool, question, attempt = "", context = "" }) {
  const response = await api.post("/ai/subjects/assist", {
    subject,
    tool,
    question,
    attempt,
    context,
  });
  return response.data;
}

export function renderAiAssist(container, { subject, tool, question, attempt, context, label = "AI 分析思路" }) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn btn-secondary";
  button.innerHTML = `<i data-lucide="sparkles" class="icon"></i><span>${label}</span>`;
  const result = document.createElement("div");
  result.className = "subject-ai-result";
  result.hidden = true;
  container.append(button, result);
  button.addEventListener("click", async () => {
    button.disabled = true;
    result.hidden = false;
    result.innerHTML = `<p class="muted">正在请求 AI 分析…</p>`;
    try {
      const data = await aiAssist({ subject, tool, question, attempt, context });
      result.innerHTML = `
        <h4>${escape(data.summary || "AI 分析")}</h4>
        ${data.steps?.length ? `<ol>${data.steps.map((step) => `<li>${escape(step)}</li>`).join("")}</ol>` : ""}
        ${data.misconceptions?.length ? `<div class="subject-ai-warning"><strong>可能的问题</strong><ul>${data.misconceptions.map((item) => `<li>${escape(item)}</li>`).join("")}</ul></div>` : ""}
        ${data.practice?.length ? `<div class="subject-ai-practice"><strong>下一步</strong><ul>${data.practice.map((item) => `<li>${escape(item)}</li>`).join("")}</ul></div>` : ""}
        <p class="field-hint">AI 结果仅作学习提示，请结合题目和老师讲解核对。</p>`;
    } catch (error) {
      result.innerHTML = `<p class="form-error">${escape(error.message || "AI 暂不可用")}</p>`;
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}
