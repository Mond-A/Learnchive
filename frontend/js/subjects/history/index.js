import { loadJSON } from "../shared/data-loader.js";
import { loadVendor } from "../shared/vendor-loader.js";
import { toolHeader, bindActions, setFeedback, stage, metric } from "../shared/tool-shell.js";
import { escapeHTML } from "../../ui.js";

let hostRef = null;
let contextRef = null;
let events = [];
let people = [];
let relations = [];
let timeline = null;
let network = null;
let activeTimelineFilter = "全部";
let activeRelationFilter = "全部";

function historicalDate(year) {
  const date = new Date(0);
  // Keep every date on the positive side of the Unix epoch so vis-timeline's
  // time axis remains stable for BCE events. Labels subtract this offset.
  date.setUTCFullYear(Number(year) + 3000, 0, 1);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

function axisLabel(value) {
  const date = value instanceof Date ? value : new Date(value);
  const year = date.getUTCFullYear() - 3000;
  return year < 0 ? `前 ${Math.abs(year)}` : String(year);
}

function cssVar(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function yearLabel(year) {
  return Number(year) < 0 ? `前 ${Math.abs(Number(year))} 年` : `${year} 年`;
}

export async function render(host, ctx) {
  hostRef = host;
  contextRef = ctx;
  await loadVendor("vis-timeline");
  await loadVendor("vis-network");
  [events, people, relations] = await Promise.all([
    loadJSON("/data/subjects/history/events.json"),
    loadJSON("/data/subjects/history/people.json"),
    loadJSON("/data/subjects/history/relations.json"),
  ]);
  if (ctx.tool.id === "people") renderPeople(host, ctx);
  else renderTimeline(host, ctx);
}

export function cleanup() {
  if (timeline) { try { timeline.destroy(); } catch { /* noop */ } }
  if (network) { try { network.destroy(); } catch { /* noop */ } }
  timeline = null; network = null; hostRef = null; contextRef = null;
}

function renderTimeline(host, ctx) {
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "交互历史时间轴",
    subtitle: "缩放、筛选和查看事件；用排序练习检查历史时间顺序。数据均标注来源。",
    actions: `<button class="btn btn-secondary" data-action="order">时间排序练习</button>`,
  })}
  <div class="subject-toolbar" id="timeline-filters">
    ${["全部", "古代", "近代", "现代"].map((period) => `<button class="btn btn-secondary ${period === "全部" ? "is-active" : ""}" data-period="${period}">${period}</button>`).join("")}
  </div>
  <div class="subject-grid subject-history-layout">
    <section class="subject-panel">
      ${stage({ id: "timeline-stage", body: `<div id="timeline-host" class="subject-timeline-host"></div>` })}
      <div class="subject-feedback" id="timeline-feedback" hidden></div>
    </section>
    <aside class="subject-panel">
      <h2>事件详情</h2>
      <div class="subject-history-detail" id="timeline-detail"><p class="muted">点击时间轴上的事件查看来源和说明。</p></div>
      <div id="timeline-order"></div>
    </aside>
  </div>`;
  bindActions(host, {
    order: () => renderOrderExercise(),
  });
  bindHistoryTimelineFilters();
  rebuildTimeline();
}

function rebuildTimeline() {
  const host = hostRef;
  if (!host) return;
  const filtered = activeTimelineFilter === "全部" ? events : events.filter((event) => event.period === activeTimelineFilter);
  const items = new vis.DataSet(filtered.map((event) => ({
    id: event.id,
    content: `<strong>${escapeHTML(event.title)}</strong><br><small>${yearLabel(event.year)}</small>`,
    start: historicalDate(event.year),
    end: event.endYear && event.endYear !== event.year ? historicalDate(event.endYear) : undefined,
    group: event.period,
    className: `history-${event.period}`,
    title: `${event.title} · ${event.source}`,
  })));
  const groups = new vis.DataSet(["古代", "近代", "现代"].map((period) => ({ id: period, content: period })));
  const container = host.querySelector("#timeline-host");
  if (timeline) { try { timeline.destroy(); } catch { /* noop */ } }
  const firstYear = Math.min(...filtered.map((event) => event.year));
  const lastYear = Math.max(...filtered.map((event) => event.endYear || event.year));
  const span = lastYear - firstYear;
  const axisStep = span > 1600 ? 200 : span > 500 ? 100 : 50;
  const padYears = Math.max(50, Math.min(200, Math.round(span * 0.08)));
  timeline = new vis.Timeline(container, items, groups, {
    start: historicalDate(firstYear - padYears),
    end: historicalDate(lastYear + padYears),
    stack: true,
    showCurrentTime: false,
    zoomable: true,
    moveable: true,
    selectable: true,
    multiselect: false,
    orientation: "top",
    height: "420px",
    margin: { item: { horizontal: 10, vertical: 8 }, axis: 16 },
    timeAxis: { scale: "year", step: axisStep },
    format: {
      majorLabels: (value) => axisLabel(value),
      minorLabels: () => "",
    },
  });
  timeline.on("select", (properties) => {
    const event = events.find((item) => item.id === properties.items[0]);
    if (!event) return;
    const detail = host.querySelector("#timeline-detail");
    detail.innerHTML = `<h3>${escapeHTML(event.title)}</h3><p>${escapeHTML(event.summary)}</p>
      <dl><dt>时间</dt><dd>${yearLabel(event.year)}${event.endYear && event.endYear !== event.year ? `—${yearLabel(event.endYear)}` : ""}</dd><dt>时期</dt><dd>${escapeHTML(event.period)} · ${escapeHTML(event.category)}</dd><dt>教材</dt><dd>${escapeHTML(event.textbook)}</dd><dt>来源</dt><dd>${escapeHTML(event.source)}</dd></dl>
      <button class="btn btn-secondary" id="add-event-error">加入错题本</button>`;
    detail.querySelector("#add-event-error").addEventListener("click", () => {
      contextRef.addError({ subject: "历史", question: `${event.title}发生于哪一年？`, studentAnswer: "（请补充）", correctAnswer: yearLabel(event.year), analysis: event.summary, knowledgePoints: [event.period, event.category], source: "subject-tool:timeline" });
    });
  });
}

function bindHistoryTimelineFilters() {
  hostRef.querySelectorAll("[data-period]").forEach((button) => {
    button.addEventListener("click", () => {
      activeTimelineFilter = button.dataset.period;
      hostRef.querySelectorAll("[data-period]").forEach((item) => item.classList.toggle("is-active", item === button));
      rebuildTimeline();
    });
  });
}

function renderOrderExercise() {
  const node = hostRef.querySelector("#timeline-order");
  const selected = [...events].sort(() => Math.random() - 0.5).slice(0, 5);
  const sorted = [...selected].sort((a, b) => a.year - b.year);
  node.innerHTML = `<hr><h3>时间排序练习</h3><p class="field-hint">按时间从早到晚点击事件。</p><div id="order-pool">${selected.sort(() => Math.random() - 0.5).map((event) => `<button class="subject-poem-item" data-order-id="${event.id}">${escapeHTML(event.title)}</button>`).join("")}</div><div id="order-result" class="subject-math-readout"></div>`;
  const picked = [];
  node.querySelectorAll("[data-order-id]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.disabled) return;
      button.disabled = true;
      button.classList.add("is-active");
      picked.push(button.dataset.orderId);
      if (picked.length === selected.length) {
        const right = picked.every((id, index) => id === sorted[index].id);
        node.querySelector("#order-result").innerHTML = `<p><strong>${right ? "顺序正确。" : "顺序不对。"}</strong></p><p>正确顺序：${sorted.map((event) => event.title).join(" → ")}</p>`;
        contextRef.recordAttempt({ subject: "history", tool: "timeline", correct: right ? 1 : 0, total: 1, detail: { selected: picked } });
        if (!right) contextRef.addError({ subject: "历史", question: "按时间先后排列这些历史事件", studentAnswer: picked.map((id) => selected.find((event) => event.id === id)?.title).join(" → "), correctAnswer: sorted.map((event) => event.title).join(" → "), analysis: "时间轴顺序练习。", knowledgePoints: ["历史时间顺序"], source: "subject-tool:timeline-order" });
      }
    });
  });
}

function renderPeople(host, ctx) {
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "历史人物关系图",
    subtitle: "只展示有来源的直接关系；不是同一事件参与者就自动连线。",
    actions: `<button class="btn btn-secondary" data-action="reload">重置视图</button>`,
  })}
  <div class="subject-toolbar" id="people-filters">
    ${["全部", "政治", "军事", "师承", "亲属"].map((type) => `<button class="btn btn-secondary ${type === "全部" ? "is-active" : ""}" data-relation="${type}">${type}</button>`).join("")}
    <input class="input" id="people-search" placeholder="搜索人物" aria-label="搜索人物" style="max-width:190px">
  </div>
  <div class="subject-grid">
    <section class="subject-panel">
      ${stage({ id: "people-stage", body: `<div id="people-network" class="subject-network-host"></div>` })}
      <div class="subject-feedback" id="people-feedback" hidden></div>
    </section>
    <aside class="subject-panel">
      <h2>人物 / 关系详情</h2>
      <div class="subject-history-detail" id="people-detail"><p class="muted">点击人物节点或关系线查看详情。</p></div>
      <p class="field-hint">关系数据已人工整理并标注来源；如发现疑点请以教材和史料核对。</p>
    </aside>
  </div>`;
  bindActions(host, { reload: () => drawNetwork() });
  bindPeopleFilters();
  drawNetwork();
}

function bindPeopleFilters() {
  hostRef.querySelectorAll("[data-relation]").forEach((button) => {
    button.addEventListener("click", () => {
      activeRelationFilter = button.dataset.relation;
      hostRef.querySelectorAll("[data-relation]").forEach((item) => item.classList.toggle("is-active", item === button));
      drawNetwork();
    });
  });
  hostRef.querySelector("#people-search").addEventListener("input", () => drawNetwork());
}

function drawNetwork() {
  const host = hostRef;
  if (!host) return;
  const search = (host.querySelector("#people-search")?.value || "").trim();
  const visiblePeople = people.filter((person) => !search || person.name.includes(search) || person.period.includes(search));
  const visibleIds = new Set(visiblePeople.map((person) => person.id));
  const visibleRelations = relations.filter((relation) => visibleIds.has(relation.from) && visibleIds.has(relation.to) && (activeRelationFilter === "全部" || relation.type === activeRelationFilter));
  const nodes = new vis.DataSet(visiblePeople.map((person) => ({
    id: person.id,
    label: person.name,
    title: `${person.name} · ${person.period}\n${person.intro}`,
    group: person.period,
    shape: "dot",
    size: 24,
    font: { face: "Noto Sans SC", color: cssVar("--md-sys-color-on-surface", "#1b1b21"), size: 14, strokeWidth: 0 },
    color: { background: cssVar("--md-sys-color-primary-container", "#dde1ff"), border: cssVar("--md-sys-color-primary", "#3f51c9") },
  })));
  const edges = new vis.DataSet(visibleRelations.map((relation, index) => ({
    id: `r-${index}`,
    from: relation.from,
    to: relation.to,
    label: relation.type,
    title: relation.detail,
    color: relationColor(relation.type),
    font: { face: "Noto Sans SC", size: 11, color: cssVar("--md-sys-color-on-surface-variant", "#46464f"), strokeWidth: 0 },
    width: 1.5,
    smooth: { type: "continuous" },
  })));
  const container = host.querySelector("#people-network");
  if (network) { try { network.destroy(); } catch { /* noop */ } }
  network = new vis.Network(container, { nodes, edges }, {
    physics: { stabilization: true, barnesHut: { gravitationalConstant: -3500, springLength: 140 } },
    interaction: { hover: true, tooltipDelay: 200, navigationButtons: true, keyboard: true },
    nodes: { borderWidth: 2, shadow: false },
    edges: { arrows: { to: { enabled: true, scaleFactor: 0.55 } }, selectionWidth: 2 },
    layout: { improvedLayout: true },
  });
  network.on("selectNode", (properties) => {
    const person = people.find((item) => item.id === properties.nodes[0]);
    if (!person) return;
    host.querySelector("#people-detail").innerHTML = `<h3>${escapeHTML(person.name)}</h3><p>${escapeHTML(person.intro)}</p><dl><dt>时期</dt><dd>${escapeHTML(person.period)}</dd><dt>生卒</dt><dd>${escapeHTML(person.years)}</dd><dt>来源</dt><dd>${escapeHTML(person.source)}</dd></dl>`;
  });
  network.on("selectEdge", (properties) => {
    const relation = visibleRelations[Number(String(properties.edges[0]).replace("r-", ""))];
    if (!relation) return;
    const from = people.find((person) => person.id === relation.from);
    const to = people.find((person) => person.id === relation.to);
    host.querySelector("#people-detail").innerHTML = `<h3>${escapeHTML(from?.name || relation.from)} — ${escapeHTML(to?.name || relation.to)}</h3><p><span class="subject-badge">${escapeHTML(relation.type)}</span></p><p>${escapeHTML(relation.detail)}</p><dl><dt>来源</dt><dd>${escapeHTML(relation.source)}</dd></dl>`;
    contextRef.recordAttempt({ subject: "history", tool: "people", correct: 1, total: 1, detail: { relation: relation.type } });
  });
}

function relationColor(type) {
  return {
    "政治": cssVar("--md-sys-color-primary", "#3f51c9"),
    "军事": cssVar("--md-sys-color-tertiary", "#8b5000"),
    "师承": cssVar("--md-sys-color-secondary", "#00696b"),
    "亲属": cssVar("--md-sys-color-success", "#2e7d32"),
  }[type] || cssVar("--md-sys-color-outline", "#777680");
}
