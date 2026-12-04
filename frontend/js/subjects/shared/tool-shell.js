/** Shared M3 shell primitives for all seven subject tools. */

import { icon } from "../../components/icons.js";
import { escapeHTML } from "../../ui.js";

export function toolHeader({ subject, tool, title, subtitle, actions = "" }) {
  return `<header class="subject-tool-header">
    <div>
      <div class="subject-tool-kicker">${escapeHTML(subject.name)} · ${escapeHTML(tool.name)}</div>
      <h2>${escapeHTML(title || tool.name)}</h2>
      <p>${escapeHTML(subtitle || tool.description || "")}</p>
    </div>
    ${actions ? `<div class="subject-tool-actions">${actions}</div>` : ""}
  </header>`;
}

export function toolTabs(subject, activeTool) {
  return `<nav class="subject-tool-tabs" aria-label="${escapeHTML(subject.name)}工具">
    ${subject.tools.map((tool) => `<a class="subject-tool-tab ${tool.id === activeTool ? "is-active" : ""}" href="#/subjects?subject=${subject.id}&tool=${tool.id}" ${tool.id === activeTool ? 'aria-current="page"' : ""}>
      ${icon(tool.icon)}<span>${escapeHTML(tool.name)}</span>
    </a>`).join("")}
  </nav>`;
}

export function stage({ id = "subject-stage", className = "", label = "交互区域", body = "" }) {
  return `<section class="subject-stage ${className}" id="${id}" aria-label="${escapeHTML(label)}">${body}</section>`;
}

export function metric(label, value, tone = "") {
  return `<div class="subject-metric ${tone ? `is-${tone}` : ""}"><span>${escapeHTML(label)}</span><strong>${escapeHTML(value)}</strong></div>`;
}

export function toolbar(buttons) {
  return `<div class="subject-toolbar">${buttons.map((button) => `<button type="button" class="btn ${button.variant || "btn-secondary"} ${button.active ? "is-active" : ""}" data-action="${escapeHTML(button.action)}">${button.icon ? icon(button.icon) : ""}<span>${escapeHTML(button.label)}</span></button>`).join("")}</div>`;
}

export function field({ label, id, type = "text", value = "", min, max, step, hint, options, disabled = false }) {
  const common = `id="${escapeHTML(id)}" name="${escapeHTML(id)}" ${disabled ? "disabled" : ""}`;
  if (type === "select") {
    return `<label class="subject-field"><span>${escapeHTML(label)}</span><select class="input" ${common}>${(options || []).map((option) => `<option value="${escapeHTML(option.value)}" ${String(option.value) === String(value) ? "selected" : ""}>${escapeHTML(option.label)}</option>`).join("")}</select>${hint ? `<small>${escapeHTML(hint)}</small>` : ""}</label>`;
  }
  if (type === "textarea") {
    return `<label class="subject-field"><span>${escapeHTML(label)}</span><textarea class="input textarea" ${common} rows="4">${escapeHTML(value)}</textarea>${hint ? `<small>${escapeHTML(hint)}</small>` : ""}</label>`;
  }
  return `<label class="subject-field"><span>${escapeHTML(label)}</span><input class="input" type="${escapeHTML(type)}" ${common} value="${escapeHTML(value)}" ${min !== undefined ? `min="${min}"` : ""} ${max !== undefined ? `max="${max}"` : ""} ${step !== undefined ? `step="${step}"` : ""}>${hint ? `<small>${escapeHTML(hint)}</small>` : ""}</label>`;
}

export function feedback(message, tone = "info") {
  return `<div class="subject-feedback is-${escapeHTML(tone)}" role="status">${escapeHTML(message)}</div>`;
}

export function emptyPanel(title, message, iconName = "sparkles") {
  return `<div class="subject-empty">${icon(iconName)}<h3>${escapeHTML(title)}</h3><p>${escapeHTML(message)}</p></div>`;
}

export function setFeedback(host, selector, message, tone = "info") {
  const node = host.querySelector(selector);
  if (!node) return;
  node.className = `subject-feedback is-${tone}`;
  node.textContent = message;
  node.hidden = false;
}

export function clearFeedback(host, selector) {
  const node = host.querySelector(selector);
  if (node) {
    node.textContent = "";
    node.hidden = true;
  }
}

export function bindActions(host, handlers) {
  host.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const handler = handlers[button.dataset.action];
      if (handler) handler(button);
    });
  });
}

export function element(html) {
  const template = document.createElement("template");
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}

export function formatPercent(value) {
  const number = Number(value);
  return Number.isFinite(number) ? `${Math.round(number)}%` : "—";
}
