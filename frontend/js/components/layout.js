/** Application shell: Material 3 navigation rail, app bar and bottom bar. */

import { icon, refreshIcons } from "./icons.js";
import { initials } from "../ui.js";

export const NAV_GROUPS = [
  {
    label: "学习总览",
    items: [
      {
        route: "dashboard",
        label: "学习概览",
        icon: "layout-dashboard",
        description: "今天的任务、专注记录和整体进度",
      },
      {
        route: "planner",
        label: "任务与计划",
        icon: "calendar-days",
        description: "记录作业、安排今天要做的事",
      },
      {
        route: "analytics",
        label: "成绩分析",
        icon: "chart-line",
        description: "查看考试记录和成绩变化",
      },
      {
        route: "ai-toolbox",
        label: "AI 学习助手",
        icon: "sparkles",
        description: "批改作文、润色表达、分析句子和出题",
      },
      {
        route: "ai-grading",
        label: "AI 批阅",
        icon: "clipboard-check",
        description: "批阅已完成作业，并把错题加入错题本",
      },
      {
        route: "notes",
        label: "课堂笔记",
        icon: "notebook-pen",
        description: "整理笔记、公式和知识点",
      },
    ],
  },
  {
    label: "学习工具",
    items: [
      {
        route: "subjects",
        label: "学科工具",
        icon: "shapes",
        description: "数学、语文、英语、生物、地理、历史和物理实验",
      },
      {
        route: "focus",
        label: "专注计时",
        icon: "timer",
        description: "用番茄钟记录专注时间",
      },
      {
        route: "flashcards",
        label: "记忆闪卡",
        icon: "layers",
        description: "用主动回忆复习重点知识",
      },
      {
        route: "errors",
        label: "错题复习",
        icon: "clipboard-list",
        description: "整理错题、分析原因并安排复习",
      },
      {
        route: "reports",
        label: "学习报告",
        icon: "file-text",
        description: "回看一天的学习记录和小结",
      },
    ],
  },
];

const SETTINGS_ITEM = {
  route: "settings",
  label: "设置",
  icon: "settings",
  description: "个人资料、学习偏好和 AI 模型",
};

const ROUTE_LABELS = Object.fromEntries(
  [...NAV_GROUPS.flatMap((group) => group.items), SETTINGS_ITEM].map((item) => [
    item.route,
    item.label,
  ])
);
const PRIMARY_ROUTES = ["dashboard", "planner", "analytics", "ai-toolbox"];
const MORE_ROUTES = ["ai-grading", "subjects", "notes", "focus", "flashcards", "errors", "reports", "settings"];

function railItem(item, extraClass = "") {
  return `<a class="micl-navigationrail__item ${extraClass}" href="#/${item.route}" data-route="${item.route}" title="${item.description || item.label}">
    <span class="micl-navigationrail__icon">${icon(item.icon)}</span>
    <span class="micl-navigationrail__text">${item.label}</span>
  </a>`;
}

function bottomItem(item) {
  return `<a class="micl-navigationbar__item" href="#/${item.route}" data-route="${item.route}" title="${item.description || item.label}">
    <span class="micl-navigationbar__icon">${icon(item.icon)}</span>
    <span class="micl-navigationbar__text">${item.label}</span>
  </a>`;
}

function moreItem(item) {
  return `<a class="learnchive-sheet-link" href="#/${item.route}" data-route="${item.route}">
    <span class="learnchive-sheet-link__icon">${icon(item.icon)}</span>
    <span><strong>${item.label}</strong><small>${item.description || ""}</small></span>
  </a>`;
}

function allItems() {
  return [...NAV_GROUPS.flatMap((group) => group.items), SETTINGS_ITEM];
}

function moreItems() {
  return allItems().filter((item) => MORE_ROUTES.includes(item.route));
}

export function mountLayout(root) {
  const guest = Boolean(window.__STUDYFLOW_GUEST__);
  const switched = Boolean(window.__STUDYFLOW_GUEST_SWITCHED__);
  const primaryItems = allItems().filter((item) => PRIMARY_ROUTES.includes(item.route));

  root.innerHTML = `
    <a class="skip-link" href="#page-content">跳到主要内容</a>
    <div class="app-shell">
      <nav class="micl-navigationrail learnchive-rail" id="app-rail" aria-label="主导航">
        <a href="#/dashboard" class="learnchive-rail-brand" aria-label="Learnchive 首页">
          <span class="brand-mark">${icon("book-open-check")}</span>
          <span class="learnchive-rail-brandtext">Learnchive</span>
        </a>
        <div class="micl-navigationrail__content">
          ${primaryItems.map((item) => railItem(item)).join("")}
          ${moreItems()
            .filter((item) => item.route !== "settings")
            .map((item) => railItem(item, "learnchive-drawer-extra"))
            .join("")}
          <button type="button" class="micl-navigationrail__item learnchive-nav-more" id="rail-more" popovertarget="more-sheet" aria-haspopup="dialog">
            <span class="micl-navigationrail__icon">${icon("layout-grid")}</span>
            <span class="micl-navigationrail__text">更多</span>
          </button>
        </div>
        <div class="learnchive-rail-footer">
          <a class="learnchive-rail-user" href="#/settings" aria-label="打开个人设置">
            <span class="avatar js-user-avatar">${guest ? "访" : "同学"}</span>
          </a>
          <a class="learnchive-rail-settings" href="#/settings" data-route="settings" title="${SETTINGS_ITEM.description}">
            ${icon("settings")}
          </a>
        </div>
      </nav>

      <div class="app-main">
        <header class="micl-appbar learnchive-appbar">
          <div class="micl-appbar__headline">
            <h1>Learnchive</h1>
            <p class="micl-appbar__subtitle"><span id="appbar-route">学习概览</span><span class="learnchive-appbar-sep">·</span><span class="learnchive-appbar-note">专注每一个学习瞬间</span></p>
          </div>
          <div class="micl-appbar__trailing learnchive-appbar-actions">
            <span class="learnchive-ai-chip js-appbar-ai" data-state="loading" role="status" title="AI 服务状态">
              <span class="ai-status-dot"></span>
              <span class="js-ai-label">检查中</span>
            </span>
            <a href="#/settings" class="learnchive-avatar js-user-avatar" aria-label="打开个人设置">${guest ? "访" : "同学"}</a>
          </div>
        </header>

        ${guest ? `<div class="guest-banner" role="status">
          <div><strong>${switched ? "已退出正式账户，进入访客模式" : "访客模式"}</strong><span>数据只保存在当前浏览器，不会自动上传。清除浏览器数据或更换设备可能丢失。</span></div>
          <div class="guest-banner-actions">
            <a class="guest-banner-link" href="/login">登录正式账户以使用智能工具并备份</a>
            <button type="button" class="guest-clear-button" data-guest-clear>清除本地访客数据</button>
          </div>
        </div>` : ""}
        <main id="page-content" class="page-content" tabindex="-1"></main>

        <footer class="app-footer">
          <span>Learnchive · 专注每一个学习瞬间</span>
          <span class="footer-note">本地数据存储 · AI 结果需人工核对</span>
        </footer>
      </div>

      <nav class="micl-navigationbar micl-navigationbar--tall learnchive-bottomnav" aria-label="移动端主导航">
        <div class="micl-navigationbar__content" role="menu">
          ${primaryItems.map(bottomItem).join("")}
          <button type="button" class="micl-navigationbar__item learnchive-nav-more" id="bottom-more" popovertarget="more-sheet" aria-haspopup="dialog" role="menuitem">
            <span class="micl-navigationbar__icon">${icon("layout-grid")}</span>
            <span class="micl-navigationbar__text">更多</span>
          </button>
        </div>
      </nav>

      <dialog id="more-sheet" class="micl-bottomsheet learnchive-more-sheet" popover aria-label="更多学习功能">
        <div class="micl-bottomsheet__content">
          <div class="learnchive-sheet-handle" aria-hidden="true"></div>
          <div class="learnchive-sheet-head">
            <div>
              <p class="learnchive-sheet-kicker">全部功能</p>
              <h2>继续你的学习</h2>
            </div>
            <button type="button" class="icon-button learnchive-sheet-close" popovertarget="more-sheet" popovertargetaction="hide" aria-label="关闭更多功能">${icon("x")}</button>
          </div>
          <div class="learnchive-sheet-grid">
            ${moreItems().map(moreItem).join("")}
          </div>
          <div class="learnchive-sheet-account">
            <span class="avatar js-user-avatar">${guest ? "访" : "同学"}</span>
            <div><strong class="js-user-name">${guest ? "访客同学" : "同学"}</strong><span class="js-user-subtitle">${guest ? "访客模式 · 仅当前设备" : "本地学习空间"}</span></div>
            <button class="micl-button-text-s learnchive-logout" id="logout-button" type="button">${guest ? "退出访客模式" : "退出登录"}</button>
          </div>
          <p class="learnchive-sheet-version"><span class="js-app-version">Learnchive</span> · Material 3 Expressive</p>
        </div>
      </dialog>
    </div>
  `;
  bindShell(root);
  refreshIcons(root);
  return root.querySelector("#page-content");
}

function bindShell(root) {
  const logoutButton = root.querySelector("#logout-button");
  const moreSheet = root.querySelector("#more-sheet");

  root.querySelector("[data-guest-clear]")?.addEventListener("click", async () => {
    if (!window.confirm("清除当前设备上的全部访客数据？此操作不可撤销，正式账户数据不会受影响。")) return;
    try {
      const { clearGuestData } = await import("../guest-store.js");
      await clearGuestData();
      window.location.reload();
    } catch (_) {
      window.alert("清除失败，请稍后重试。");
    }
  });

  logoutButton?.addEventListener("click", async () => {
    if (logoutButton.disabled) return;
    logoutButton.disabled = true;
    if (window.__STUDYFLOW_GUEST__) {
      window.location.assign("/login");
      return;
    }
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
      });
    } catch (_) {
      // Navigate to the public page even if the network request failed; the
      // server-side session guard remains authoritative.
    } finally {
      window.location.assign("/login");
    }
  });

  moreSheet?.querySelectorAll("a[data-route]").forEach((link) => {
    link.addEventListener("click", () => {
      if (moreSheet.matches(":popover-open")) moreSheet.hidePopover();
    });
  });
}

export function setActiveNav(routeName) {
  const route = routeName || "";
  document.querySelectorAll("[data-route]").forEach((item) => {
    const active = item.dataset.route === route;
    item.classList.toggle("is-active", active);
    if (active) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });

  const routeLabel = ROUTE_LABELS[route] || "学习概览";
  const topbarRoute = document.querySelector("#appbar-route");
  if (topbarRoute) topbarRoute.textContent = routeLabel;

  document.body.dataset.route = route;
  const moreSheet = document.querySelector("#more-sheet");
  if (moreSheet?.matches(":popover-open")) moreSheet.hidePopover();
}

export function applyMeta(meta) {
  if (!meta) return;
  const user = meta.user || {};
  const name = user.display_name || "同学";
  document.querySelectorAll(".js-user-name").forEach((node) => {
    node.textContent = name;
  });
  document.querySelectorAll(".js-user-avatar").forEach((node) => {
    node.textContent = initials(name);
    if (user.avatar_color) {
      node.style.backgroundColor = user.avatar_color;
      node.style.color = "#fff";
    }
  });
  document.querySelectorAll(".js-user-subtitle").forEach((node) => {
    node.textContent = window.__STUDYFLOW_GUEST__
      ? "访客模式 · 仅当前设备"
      : (meta.account?.email || "本地学习空间");
    if (!window.__STUDYFLOW_GUEST__ && meta.account?.email) node.title = meta.account.email;
  });
  const version = document.querySelector(".js-app-version");
  if (version && meta.app) version.textContent = `${meta.app.name} ${meta.app.version.split("-")[0]}`;

  const ai = meta.ai;
  if (!ai) return;
  const textMode = ai.text?.effective_mode;
  const visionMode = ai.vision?.effective_mode;
  const modes = [textMode, visionMode];
  let state = "live";
  let label = "AI 已连接";
  let detail = "";
  if (modes.every((mode) => mode === "unavailable")) {
    state = "unavailable";
    label = "AI 未配置";
    detail = "配置密钥后启用";
  } else if (modes.includes("demo") || modes.includes("unavailable")) {
    state = "demo";
    label = "AI 演示";
    detail = "结果仅供体验";
  } else {
    const providerName = (provider) =>
      ({ deepseek: "DeepSeek", qwen: "Qwen", kimi: "Kimi", glm: "GLM" })[
        String(provider || "").toLowerCase()
      ] || provider;
    label = "AI 已连接";
    detail = [ai.text?.provider, ai.vision?.provider]
      .filter(Boolean)
      .map(providerName)
      .join(" · ");
  }

  const chip = document.querySelector(".js-appbar-ai");
  if (chip) {
    chip.dataset.state = state;
    chip.title = `${label} · ${detail}`;
    const labelNode = chip.querySelector(".js-ai-label");
    if (labelNode) labelNode.textContent = label;
  }
}
