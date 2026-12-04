/** Subject-tool hub and per-subject workspace. */

import { api } from "../api.js";
import { icon, refreshIcons } from "../components/icons.js";
import { showToast } from "../components/toast.js";
import { getProgress, recordAttempt, addError, addFlashcard } from "../subjects/shared/progress.js";
import { aiAssist } from "../subjects/shared/ai-assist.js";
import { SUBJECTS, getSubject, getTool } from "../subjects/registry.js";
import { escapeHTML } from "../ui.js";

const loaders = {
  math: () => import("../subjects/math/index.js"),
  chinese: () => import("../subjects/chinese/index.js"),
  english: () => import("../subjects/english/index.js"),
  biology: () => import("../subjects/biology/index.js"),
  geography: () => import("../subjects/geography/index.js"),
  history: () => import("../subjects/history/index.js"),
  physics: () => import("../subjects/physics/index.js"),
};

let activeToolCleanup = null;
let pageRoot = null;

function hubMarkup(progress) {
  const bySubject = progress?.by_subject || {};
  return `<div class="page-shell subject-hub">
    <header class="subject-hub-hero">
      <div class="subject-hub-copy">
        <p class="page-kicker">学科工具</p>
        <h1>把知识变成可以操作的东西</h1>
        <p>七种学科工作台：计算、画图、模拟、识图、排序、填空。程序负责判定，AI 负责讲解。</p>
      </div>
      <div class="subject-hub-orbit" aria-hidden="true">
        ${SUBJECTS.slice(0, 7).map((subject, index) => `<span style="--i:${index}">${icon(subject.icon)}</span>`).join("")}
      </div>
    </header>
    <div class="subject-hub-grid">
      ${SUBJECTS.map((subject) => {
        const stat = bySubject[subject.id] || {};
        return `<section class="subject-hub-card" style="--subject-color:${subject.color}">
          <div class="subject-hub-card-head">
            <span class="subject-hub-icon">${icon(subject.icon)}</span>
            <span class="subject-hub-count">${subject.tools.length} 个工具</span>
          </div>
          <h2>${escapeHTML(subject.name)}</h2>
          <p>${escapeHTML(subject.description)}</p>
          <div class="subject-hub-stats">
            <span>${stat.attempts ? `${stat.attempts} 次练习` : "还没有练习记录"}</span>
            ${stat.attempts ? `<strong>${stat.accuracy}%</strong>` : ""}
          </div>
          <div class="subject-hub-links">
            ${subject.tools.map((tool) => `<a href="#/subjects?subject=${subject.id}&tool=${tool.id}">${icon(tool.icon)}${escapeHTML(tool.name)}</a>`).join("")}
          </div>
        </section>`;
      }).join("")}
    </div>
    <p class="subject-hub-footnote">${icon("shield-check")} 学科工具不会替换现有 AI 学习助手、错题本、闪卡或学习记录。练习可保存到当前账户。</p>
  </div>`;
}

function subjectMarkup(subject, tool, progress) {
  const stat = progress?.by_subject?.[subject.id] || {};
  const subjectStats = subject.tools.map((item) => {
    const itemStat = progress?.by_tool?.find((entry) => entry.subject === subject.id && entry.tool === item.id);
    return `<a class="subject-tool-tab ${item.id === tool.id ? "is-active" : ""}" href="#/subjects?subject=${subject.id}&tool=${item.id}" ${item.id === tool.id ? 'aria-current="page"' : ""}>
      ${icon(item.icon)}<span>${escapeHTML(item.name)}</span>
      ${itemStat ? `<small>${itemStat.accuracy}%</small>` : ""}
    </a>`;
  }).join("");
  return `<div class="page-shell subject-workspace" style="--subject-color:${subject.color}">
    <div class="subject-workspace-top">
      <a class="text-link subject-back" href="#/subjects">${icon("arrow-left")} 全部学科</a>
      <div class="subject-workspace-summary">
        ${stat.attempts ? `<span>已练习 ${stat.attempts} 次</span><strong>${stat.accuracy}%</strong>` : `<span>从一次真实操作开始</span>`}
      </div>
    </div>
    <header class="subject-workspace-header">
      <div class="subject-workspace-title">
        <span class="subject-hub-icon">${icon(subject.icon)}</span>
        <div><p class="page-kicker">${escapeHTML(subject.name)}</p><h1>${escapeHTML(tool.name)}</h1><p>${escapeHTML(tool.description)}</p></div>
      </div>
    </header>
    <nav class="subject-tool-tabs" aria-label="${escapeHTML(subject.name)}工具">${subjectStats}</nav>
    <div id="subject-tool-body" class="subject-tool-body" data-subject="${subject.id}" data-tool="${tool.id}"></div>
  </div>`;
}

export default {
  title: "学科工具",
  async render(host, { query = {} } = {}) {
    pageRoot = host;
    const requestedSubject = getSubject(query.subject);
    if (!requestedSubject) {
      let progress = null;
      try {
        progress = await getProgress();
      } catch {
        progress = null;
      }
      host.innerHTML = hubMarkup(progress);
      refreshIcons(host);
      return;
    }
    const tool = getTool(requestedSubject.id, query.tool) || requestedSubject.tools[0];
    let progress = null;
    try {
      progress = await getProgress(requestedSubject.id);
    } catch {
      progress = null;
    }
    host.innerHTML = subjectMarkup(requestedSubject, tool, progress);
    refreshIcons(host);
    const toolHost = host.querySelector("#subject-tool-body");
    toolHost.innerHTML = `<div class="subject-loading" role="status">${icon("loader-circle")}<span>正在加载工具…</span></div>`;
    const context = {
      subject: requestedSubject,
      tool,
      query,
      navigateTool(toolId) {
        window.location.hash = `#/subjects?subject=${requestedSubject.id}&tool=${toolId}`;
      },
      toast: showToast,
      recordAttempt,
      addError,
      addFlashcard,
      aiAssist,
    };
    try {
      const module = await loaders[requestedSubject.id]();
      if (typeof module.cleanup === "function") activeToolCleanup = module.cleanup;
      await module.render(toolHost, context);
      refreshIcons(toolHost);
    } catch (error) {
      console.error("Subject tool failed", error);
      toolHost.innerHTML = `<div class="subject-error">${icon("triangle-alert")}<h2>这个工具暂时没有加载成功</h2><p>${escapeHTML(error.message || "请稍后重试")}</p></div>`;
      refreshIcons(toolHost);
    }
  },
  cleanup() {
    try {
      if (activeToolCleanup) activeToolCleanup();
    } catch (error) {
      console.warn("Subject tool cleanup failed", error);
    }
    activeToolCleanup = null;
    pageRoot = null;
  },
};
