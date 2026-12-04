import { toolHeader, bindActions, setFeedback, stage, field, metric } from "../shared/tool-shell.js";
import { escapeHTML } from "../../ui.js";

let hostRef = null;
let contextRef = null;
let timers = [];

function clearTimers() {
  timers.forEach((timer) => clearInterval(timer));
  timers = [];
}

export function cleanup() {
  clearTimers();
  hostRef = null;
  contextRef = null;
}

export async function render(host, ctx) {
  hostRef = host;
  contextRef = ctx;
  const id = ctx.tool.id;
  if (id === "cells") renderCells();
  else if (id === "photosynthesis") renderPhotosynthesis();
  else if (id === "respiration") renderRespiration();
  else if (id === "ecosystem") renderEcosystem();
  else renderMicroscope();
}

function shell(title, subtitle, body) {
  return `${toolHeader({ subject: contextRef.subject, tool: contextRef.tool, title, subtitle })}${body}`;
}

function questionPanel(id, question, options) {
  return `<div class="subject-panel"><h3>实验问题</h3><p>${question}</p><div class="subject-toolbar" id="${id}-options">${options.map((option, index) => `<button class="btn btn-secondary" data-option="${index}">${escapeHTML(option.label)}</button>`).join("")}</div><div class="subject-feedback" id="${id}-result" hidden></div></div>`;
}

function bindQuestion(id, correctIndex, explanation, subjectTool) {
  hostRef.querySelectorAll(`#${id}-options [data-option]`).forEach((button) => {
    button.addEventListener("click", () => {
      const right = Number(button.dataset.option) === correctIndex;
      setFeedback(hostRef, `#${id}-result`, right ? `正确。${explanation}` : `再想想：${explanation}`, right ? "success" : "warning");
      contextRef.recordAttempt({ subject: "biology", tool: subjectTool, correct: right ? 1 : 0, total: 1, detail: { experiment: subjectTool } });
      if (!right) contextRef.addError({ subject: "生物", question: hostRef.querySelector(`#${id}-options`).closest(".subject-panel").querySelector("p").textContent, studentAnswer: button.textContent, correctAnswer: hostRef.querySelectorAll(`#${id}-options [data-option]`)[correctIndex].textContent, analysis: explanation, knowledgePoints: ["生物实验"], source: `subject-tool:${subjectTool}` });
    });
  });
}

function dataTable(id, headers) {
  return `<table class="subject-data-table" id="${id}"><thead><tr>${headers.map((header) => `<th>${escapeHTML(header)}</th>`).join("")}</tr></thead><tbody></tbody></table>`;
}

function addRow(id, values) {
  const body = hostRef.querySelector(`#${id} tbody`);
  if (!body) return;
  const row = document.createElement("tr");
  row.innerHTML = values.map((value) => `<td>${escapeHTML(value)}</td>`).join("");
  body.prepend(row);
}

// ── microscope ────────────────────────────────────────────────────────────
function renderMicroscope() {
  hostRef.innerHTML = shell("显微镜观察模拟", "调节焦距和放大倍数，观察植物/动物细胞装片。焦距越合适，细胞结构越清晰。", `
    <div class="subject-grid">
      <section class="subject-panel">
        <div class="subject-toolbar"><button class="btn btn-secondary" data-action="plant">植物细胞装片</button><button class="btn btn-secondary" data-action="animal">动物细胞装片</button><button class="btn btn-secondary" data-action="reset">重置</button></div>
        <div class="subject-microscope" id="microscope-stage"></div>
        <div class="subject-grid">
          ${field({ label: "焦距", id: "focus", type: "range", value: 40, min: 0, max: 100, step: 1 })}
          ${field({ label: "放大倍数", id: "zoom", type: "range", value: 4, min: 1, max: 10, step: 1 })}
        </div>
        <div class="subject-toolbar"><button class="btn btn-primary" data-action="record">记录观察</button><button class="btn btn-secondary" data-action="check-focus">检查焦距</button></div>
        <div class="subject-feedback" id="micro-feedback" hidden></div>
      </section>
      <aside class="subject-panel">
        <h2>观察记录</h2>
        ${dataTable("micro-data", ["装片", "焦距", "放大", "清晰度"])}
        ${questionPanel("micro-q", "用显微镜观察时，先降低镜筒，再调节哪一结构使物像清晰？", [{ label: "粗准焦螺旋" }, { label: "细准焦螺旋" }, { label: "反光镜" }, { label: "遮光器" }])}
      </aside>
    </div>`);
  let type = "plant";
  const draw = () => {
    const focus = Number(hostRef.querySelector("#focus").value);
    const zoom = Number(hostRef.querySelector("#zoom").value);
    const quality = Math.max(0, 100 - Math.abs(focus - 42) * 2.4);
    const cells = Array.from({ length: 9 }, (_, index) => {
      const row = Math.floor(index / 3); const col = index % 3;
      const x = 110 + col * 100; const y = 100 + row * 90;
      return `<g opacity="${0.25 + quality / 130}" filter="url(#blur-${quality < 50 ? "low" : "high"})">
        <rect x="${x}" y="${y}" width="78" height="68" rx="${type === "plant" ? 12 : 28}" fill="${type === "plant" ? "var(--md-sys-color-success)" : "var(--md-sys-color-tertiary-container)"}" stroke="var(--md-sys-color-outline)" stroke-width="2"></rect>
        ${type === "plant" ? `<rect x="${x + 26}" y="${y + 20}" width="26" height="25" rx="8" fill="var(--md-sys-color-primary-container)"></rect>` : `<circle cx="${x + 38}" cy="${y + 34}" r="14" fill="var(--md-sys-color-primary-container)"></circle>`}
      </g>`;
    }).join("");
    hostRef.querySelector("#microscope-stage").innerHTML = `<svg viewBox="0 0 500 380" width="100%" height="100%" role="img" aria-label="显微镜视野中的细胞">
      <defs><filter id="blur-low"><feGaussianBlur stdDeviation="4"></feGaussianBlur></filter><filter id="blur-high"><feGaussianBlur stdDeviation="0.7"></feGaussianBlur></filter></defs>
      <circle cx="250" cy="190" r="185" fill="var(--md-sys-color-surface-container-highest)"></circle>
      <g transform="translate(250 190) scale(${0.7 + zoom / 16}) translate(-250 -190)">${cells}</g>
      <circle cx="250" cy="190" r="185" fill="none" stroke="var(--md-sys-color-outline)" stroke-width="3"></circle>
    </svg>`;
    hostRef.querySelector("#micro-feedback").hidden = true;
    return { focus, zoom, quality };
  };
  ["#focus", "#zoom"].forEach((id) => hostRef.querySelector(id).addEventListener("input", draw));
  bindActions(hostRef, {
    plant: () => { type = "plant"; draw(); },
    animal: () => { type = "animal"; draw(); },
    reset: () => { hostRef.querySelector("#focus").value = 40; hostRef.querySelector("#zoom").value = 4; draw(); },
    record: () => { const value = draw(); addRow("micro-data", [type === "plant" ? "植物细胞" : "动物细胞", value.focus, `${value.zoom}×`, `${value.quality.toFixed(0)}%`]); setFeedback(hostRef, "#micro-feedback", "观察记录已添加。", "success"); },
    "check-focus": () => { const value = draw(); setFeedback(hostRef, "#micro-feedback", value.quality > 80 ? "焦距合适，细胞结构清晰。" : "焦距偏离，继续调节。", value.quality > 80 ? "success" : "warning"); },
  });
  bindQuestion("micro-q", 1, "细准焦螺旋用于在物像基本清晰后进行微调。", "microscope");
  draw();
}

// ── cells ─────────────────────────────────────────────────────────────────
function renderCells() {
  hostRef.innerHTML = shell("植物细胞与动物细胞", "切换细胞类型，点击细胞器查看结构、功能与比较。", `
    <div class="subject-grid">
      <section class="subject-panel">
        <div class="subject-toolbar"><button class="btn btn-secondary" data-action="plant">植物细胞</button><button class="btn btn-secondary" data-action="animal">动物细胞</button><button class="btn btn-secondary" data-action="quiz">找细胞器</button></div>
        <div id="cell-stage" class="subject-microscope"></div>
        <div class="subject-feedback" id="cell-feedback" hidden></div>
      </section>
      <aside class="subject-panel"><h2>结构说明</h2><div id="cell-info">点击细胞器。</div>${questionPanel("cell-q", "植物细胞与动物细胞相比，通常特有的结构是？", [{ label: "细胞膜" }, { label: "细胞壁和叶绿体" }, { label: "细胞核" }, { label: "线粒体" }])}</aside>
    </div>`);
  let type = "plant";
  let quizTarget = null;
  const organelles = [
    { id: "wall", name: "细胞壁", x: 92, y: 190, plantOnly: true, note: "位于植物细胞最外层，起支持和保护作用。" },
    { id: "membrane", name: "细胞膜", x: 118, y: 190, note: "控制物质进出细胞。" },
    { id: "nucleus", name: "细胞核", x: 240, y: 175, note: "含有遗传物质，是细胞的控制中心。" },
    { id: "cytoplasm", name: "细胞质", x: 210, y: 285, note: "细胞内的液态部分，进行多种生命活动。" },
    { id: "mito", name: "线粒体", x: 330, y: 250, note: "进行呼吸作用，释放能量。" },
    { id: "chloroplast", name: "叶绿体", x: 350, y: 150, plantOnly: true, note: "进行光合作用，把光能转变成化学能。" },
    { id: "vacuole", name: "液泡", x: 320, y: 330, plantOnly: true, note: "植物细胞中较大的液泡含细胞液。" },
  ];
  const draw = () => {
    const visible = organelles.filter((item) => !item.plantOnly || type === "plant");
    const shapes = visible.map((item) => {
      if (item.id === "wall") return `<rect x="40" y="80" width="420" height="260" rx="38" fill="color-mix(in srgb, var(--md-sys-color-success) 25%, transparent)" stroke="var(--md-sys-color-success)" stroke-width="8" data-cell="${item.id}" style="cursor:pointer"></rect>`;
      if (item.id === "membrane") return `<rect x="80" y="110" width="340" height="200" rx="30" fill="var(--md-sys-color-surface-container-low)" stroke="var(--md-sys-color-primary)" stroke-width="4" data-cell="${item.id}" style="cursor:pointer"></rect>`;
      if (item.id === "nucleus") return `<circle cx="240" cy="190" r="44" fill="var(--md-sys-color-primary-container)" stroke="var(--md-sys-color-primary)" stroke-width="2" data-cell="${item.id}" style="cursor:pointer"></circle><text x="240" y="196" text-anchor="middle" font-size="12" fill="var(--md-sys-color-on-primary-container)">细胞核</text>`;
      if (item.id === "cytoplasm") return `<ellipse cx="220" cy="240" rx="90" ry="45" fill="none" stroke="var(--md-sys-color-outline)" stroke-dasharray="4 4" data-cell="${item.id}" style="cursor:pointer"></ellipse>`;
      if (item.id === "mito") return `<ellipse cx="330" cy="260" rx="34" ry="18" fill="var(--md-sys-color-secondary-container)" stroke="var(--md-sys-color-secondary)" data-cell="${item.id}" style="cursor:pointer"></ellipse><text x="330" y="264" text-anchor="middle" font-size="9">线粒体</text>`;
      if (item.id === "chloroplast") return `<ellipse cx="330" cy="145" rx="38" ry="18" fill="var(--md-sys-color-success)" opacity="0.7" data-cell="${item.id}" style="cursor:pointer"></ellipse><text x="330" y="149" text-anchor="middle" font-size="9">叶绿体</text>`;
      return `<ellipse cx="290" cy="290" rx="52" ry="30" fill="var(--md-sys-color-tertiary-container)" opacity="0.7" data-cell="${item.id}" style="cursor:pointer"></ellipse>`;
    }).join("");
    hostRef.querySelector("#cell-stage").innerHTML = `<svg viewBox="0 0 500 420" width="100%" height="100%" role="img" aria-label="${type === "plant" ? "植物" : "动物"}细胞结构">${shapes}</svg>`;
    hostRef.querySelectorAll("[data-cell]").forEach((node) => node.addEventListener("click", () => {
      const item = visible.find((candidate) => candidate.id === node.dataset.cell);
      if (!item) return;
      hostRef.querySelector("#cell-info").innerHTML = `<h3>${item.name}</h3><p>${item.note}</p>`;
      if (quizTarget) {
        const right = item.id === quizTarget;
        setFeedback(hostRef, "#cell-feedback", right ? `正确：${item.name}。` : `这是${item.name}，再找“${organelles.find((entry) => entry.id === quizTarget)?.name}”。`, right ? "success" : "warning");
        if (right) { quizTarget = null; contextRef.recordAttempt({ subject: "biology", tool: "cells", correct: 1, total: 1, detail: { organelle: item.id } }); }
      }
    }));
  };
  bindActions(hostRef, {
    plant: () => { type = "plant"; draw(); },
    animal: () => { type = "animal"; draw(); },
    quiz: () => { quizTarget = organelles[Math.floor(Math.random() * organelles.length)].id; setFeedback(hostRef, "#cell-feedback", `请找到：${organelles.find((item) => item.id === quizTarget)?.name}`, "info"); },
  });
  bindQuestion("cell-q", 1, "细胞壁和叶绿体是植物细胞通常具有而动物细胞没有的结构。", "cells");
  draw();
}

// ── photosynthesis ────────────────────────────────────────────────────────
function renderPhotosynthesis() {
  hostRef.innerHTML = shell("光合作用模拟", "改变光照和二氧化碳浓度，观察气泡产生和淀粉检验结果。", `
    <div class="subject-experiment-layout">
      <section class="subject-panel">
        <div class="subject-stage-head"><h2>实验装置</h2><span class="subject-badge">金鱼藻 + 光照</span></div>
        <div id="photo-stage" class="subject-microscope"></div>
        <div class="subject-grid">
          ${field({ label: "光照强度", id: "light", type: "range", value: 60, min: 0, max: 100, step: 1 })}
          ${field({ label: "CO₂ 浓度", id: "co2", type: "range", value: 50, min: 0, max: 100, step: 1 })}
        </div>
        <div class="subject-toolbar"><button class="btn btn-primary" data-action="run">收集 10 秒气体</button><button class="btn btn-secondary" data-action="starch">淀粉检验</button><button class="btn btn-secondary" data-action="reset">重置</button></div>
        <div class="subject-feedback" id="photo-feedback" hidden></div>
      </section>
      <aside class="subject-panel"><h2>实验记录</h2>${dataTable("photo-data", ["光照", "CO₂", "气泡数", "淀粉"])}${questionPanel("photo-q", "光合作用需要光，产物之一是？", [{ label: "二氧化碳" }, { label: "氧气和有机物" }, { label: "水" }, { label: "无机盐" }])}</aside>
    </div>`);
  let bubbles = 0;
  const draw = () => {
    const light = Number(hostRef.querySelector("#light").value);
    const co2 = Number(hostRef.querySelector("#co2").value);
    const rate = Math.max(0, Math.round((light / 100) * (co2 / 100) * 18));
    hostRef.querySelector("#photo-stage").innerHTML = `<svg viewBox="0 0 500 340" width="100%" height="100%" role="img" aria-label="光合作用实验装置">
      <rect x="70" y="90" width="300" height="210" rx="22" fill="var(--md-sys-color-secondary-container)" opacity="0.5" stroke="var(--md-sys-color-secondary)" stroke-width="3"></rect>
      <path d="M 120 250 Q 160 180 190 230 Q 230 150 270 230 Q 310 180 350 250" fill="none" stroke="var(--md-sys-color-success)" stroke-width="12" stroke-linecap="round"></path>
      ${Array.from({ length: Math.min(rate, 14) }, (_, index) => `<circle cx="${150 + (index % 7) * 32}" cy="${210 - Math.floor(index / 7) * 32}" r="${3 + index % 3}" fill="var(--md-sys-color-primary)" opacity="0.75"></circle>`).join("")}
      <text x="220" y="70" text-anchor="middle" fill="var(--md-sys-color-on-surface-variant)" font-size="14">光照 ${light}% · CO₂ ${co2}% · 气泡 ${rate}/10s</text>
    </svg>`;
  };
  ["#light", "#co2"].forEach((id) => hostRef.querySelector(id).addEventListener("input", draw));
  bindActions(hostRef, {
    run: () => {
      const light = Number(hostRef.querySelector("#light").value); const co2 = Number(hostRef.querySelector("#co2").value);
      const rate = Math.max(0, Math.round((light / 100) * (co2 / 100) * 18));
      bubbles = rate;
      draw();
      addRow("photo-data", [`${light}%`, `${co2}%`, String(rate), rate > 6 ? "变蓝" : "不明显"]);
      setFeedback(hostRef, "#photo-feedback", `10 秒收集到约 ${rate} 个气泡。`, rate ? "success" : "warning");
    },
    starch: () => {
      const light = Number(hostRef.querySelector("#light").value); const co2 = Number(hostRef.querySelector("#co2").value);
      const positive = light > 20 && co2 > 20;
      addRow("photo-data", [`${light}%`, `${co2}%`, String(bubbles), positive ? "变蓝" : "不明显"]);
      setFeedback(hostRef, "#photo-feedback", positive ? "淀粉检验变蓝，说明有淀粉生成。" : "缺少光照或 CO₂，淀粉生成不明显。", positive ? "success" : "warning");
      contextRef.recordAttempt({ subject: "biology", tool: "photosynthesis", correct: positive ? 1 : 0, total: 1, detail: { light, co2 } });
    },
    reset: () => { hostRef.querySelector("#light").value = 60; hostRef.querySelector("#co2").value = 50; bubbles = 0; draw(); },
  });
  bindQuestion("photo-q", 1, "光合作用把二氧化碳和水转变成有机物，并释放氧气。", "photosynthesis");
  draw();
}

// ── respiration ───────────────────────────────────────────────────────────
function renderRespiration() {
  hostRef.innerHTML = shell("呼吸作用模拟", "比较不同温度和种子状态下的气体变化与热量释放。", `
    <div class="subject-experiment-layout">
      <section class="subject-panel">
        <div class="subject-stage-head"><h2>保温瓶实验</h2><span class="subject-badge">萌发种子</span></div>
        <div id="resp-stage" class="subject-microscope"></div>
        <div class="subject-grid">
          ${field({ label: "温度（℃）", id: "resp-temp", type: "range", value: 25, min: 0, max: 50, step: 1 })}
          <label class="subject-field"><span>种子状态</span><select class="input" id="resp-state"><option value="alive">萌发种子</option><option value="dead">煮熟种子</option></select></label>
        </div>
        <div class="subject-toolbar"><button class="btn btn-primary" data-action="measure">测量 5 分钟</button><button class="btn btn-secondary" data-action="reset">重置</button></div>
        <div class="subject-feedback" id="resp-feedback" hidden></div>
      </section>
      <aside class="subject-panel"><h2>实验记录</h2>${dataTable("resp-data", ["温度", "种子", "CO₂", "温度变化"])}${questionPanel("resp-q", "呼吸作用的主要场所是？", [{ label: "细胞核" }, { label: "线粒体" }, { label: "叶绿体" }, { label: "液泡" }])}</aside>
    </div>`);
  const draw = () => {
    const temp = Number(hostRef.querySelector("#resp-temp").value);
    const alive = hostRef.querySelector("#resp-state").value === "alive";
    const active = alive ? Math.max(0, Math.round((temp / 50) * 100)) : 0;
    hostRef.querySelector("#resp-stage").innerHTML = `<svg viewBox="0 0 500 340" width="100%" height="100%" role="img" aria-label="呼吸作用保温瓶">
      <rect x="130" y="80" width="240" height="210" rx="36" fill="var(--md-sys-color-surface-container-high)" stroke="var(--md-sys-color-outline)" stroke-width="3"></rect>
      <rect x="155" y="115" width="190" height="140" rx="26" fill="color-mix(in srgb, var(--md-sys-color-tertiary-container) ${active}%, var(--md-sys-color-surface))"></rect>
      <text x="250" y="190" text-anchor="middle" fill="var(--md-sys-color-on-surface)" font-size="15">${alive ? "萌发种子" : "煮熟种子"}</text>
      <text x="250" y="220" text-anchor="middle" fill="var(--md-sys-color-on-surface-variant)" font-size="12">${temp}℃ · 活性 ${active}%</text>
      <text x="250" y="320" text-anchor="middle" fill="var(--md-sys-color-on-surface-variant)" font-size="12">澄清石灰水用于检测 CO₂</text>
    </svg>`;
  };
  hostRef.querySelector("#resp-temp").addEventListener("input", draw);
  hostRef.querySelector("#resp-state").addEventListener("change", draw);
  bindActions(hostRef, {
    measure: () => {
      const temp = Number(hostRef.querySelector("#resp-temp").value);
      const alive = hostRef.querySelector("#resp-state").value === "alive";
      const active = alive ? Math.max(0, Math.round((temp / 50) * 100)) : 0;
      addRow("resp-data", [`${temp}℃`, alive ? "萌发" : "煮熟", `${active}%`, active > 50 ? "升温" : "不明显"]);
      setFeedback(hostRef, "#resp-feedback", alive ? "萌发种子进行呼吸作用，释放 CO₂ 和热量。" : "煮熟种子失去活性，呼吸作用不明显。", alive ? "success" : "info");
      contextRef.recordAttempt({ subject: "biology", tool: "respiration", correct: alive ? 1 : 0, total: 1, detail: { temp, alive } });
    },
    reset: () => { hostRef.querySelector("#resp-temp").value = 25; hostRef.querySelector("#resp-state").value = "alive"; draw(); },
  });
  bindQuestion("resp-q", 1, "线粒体是呼吸作用的主要场所。", "respiration");
  draw();
}

// ── ecosystem ─────────────────────────────────────────────────────────────
function renderEcosystem() {
  hostRef.innerHTML = shell("生态系统模拟", "调整植物、植食动物和捕食者数量，观察种群在 12 年中的变化。", `
    <div class="subject-experiment-layout">
      <section class="subject-panel">
        <div id="eco-stage"></div>
        <div class="subject-grid cols-3">
          ${field({ label: "初始植物", id: "eco-plants", type: "range", value: 100, min: 20, max: 180, step: 5 })}
          ${field({ label: "初始植食动物", id: "eco-herb", type: "range", value: 30, min: 5, max: 80, step: 1 })}
          ${field({ label: "初始捕食者", id: "eco-pred", type: "range", value: 8, min: 0, max: 30, step: 1 })}
        </div>
        <div class="subject-toolbar"><button class="btn btn-primary" data-action="run">模拟 12 年</button><button class="btn btn-secondary" data-action="reset">重置</button></div>
        <div class="subject-feedback" id="eco-feedback" hidden></div>
      </section>
      <aside class="subject-panel"><h2>观察</h2><div id="eco-summary" class="subject-math-readout">调整参数后开始模拟。</div>${questionPanel("eco-q", "在这个生态系统中，植物属于？", [{ label: "生产者" }, { label: "消费者" }, { label: "分解者" }, { label: "非生物环境" }])}</aside>
    </div>`);
  const drawChart = (series) => {
    const width = 680; const height = 260; const left = 36; const top = 20; const bottom = 30;
    const max = Math.max(100, ...series.flatMap((item) => [item.plants, item.herb, item.pred]));
    const x = (index) => left + index * (width - left - 20) / 11;
    const y = (value) => top + (height - top - bottom) * (1 - value / max);
    const line = (field, color) => `<polyline points="${series.map((item, index) => `${x(index)},${y(item[field])}`).join(" ")}" fill="none" stroke="${color}" stroke-width="3"></polyline>`;
    hostRef.querySelector("#eco-stage").innerHTML = `<svg viewBox="0 0 680 260" class="subject-ecosystem-chart" role="img" aria-label="种群变化折线图">
      <rect width="680" height="260" fill="var(--md-sys-color-surface)"></rect>
      ${[0, 25, 50, 75, 100].map((value) => `<line x1="${left}" y1="${y(max * value / 100)}" x2="${width - 20}" y2="${y(max * value / 100)}" stroke="var(--md-sys-color-outline-variant)"></line>`).join("")}
      ${line("plants", "var(--md-sys-color-success)")}${line("herb", "var(--md-sys-color-primary)")}${line("pred", "var(--md-sys-color-tertiary)")}
      <text x="8" y="16" fill="var(--md-sys-color-on-surface-variant)" font-size="11">绿：植物 · 蓝：植食动物 · 橙：捕食者</text>
      ${series.map((item, index) => `<text x="${x(index)}" y="${height - 8}" text-anchor="middle" fill="var(--md-sys-color-on-surface-variant)" font-size="9">${index + 1}年</text>`).join("")}
    </svg>`;
  };
  bindActions(hostRef, {
    run: () => {
      let plants = Number(hostRef.querySelector("#eco-plants").value);
      let herb = Number(hostRef.querySelector("#eco-herb").value);
      let pred = Number(hostRef.querySelector("#eco-pred").value);
      const series = [];
      for (let year = 0; year < 12; year++) {
        series.push({ plants, herb, pred });
        const growth = plants * 0.22 * (1 - plants / 200);
        const eaten = herb * 0.055;
        const herbGrowth = herb * 0.12 * (plants / 160) - pred * 0.09;
        const predGrowth = pred * 0.11 * (herb / 60) - pred * 0.04;
        plants = Math.max(0, Math.min(200, plants + growth - eaten));
        herb = Math.max(0, Math.min(100, herb + herbGrowth));
        pred = Math.max(0, Math.min(40, pred + predGrowth));
      }
      drawChart(series);
      const last = series[series.length - 1];
      hostRef.querySelector("#eco-summary").innerHTML = `<p>12 年后：植物 ${last.plants.toFixed(0)}、植食动物 ${last.herb.toFixed(0)}、捕食者 ${last.pred.toFixed(0)}。</p><p>三者相互制约，植物是生产者，动物是消费者。</p>`;
      setFeedback(hostRef, "#eco-feedback", "模拟完成；改变初始数量再比较曲线。", "success");
      contextRef.recordAttempt({ subject: "biology", tool: "ecosystem", correct: 1, total: 1, detail: { last } });
    },
    reset: () => { hostRef.querySelector("#eco-plants").value = 100; hostRef.querySelector("#eco-herb").value = 30; hostRef.querySelector("#eco-pred").value = 8; hostRef.querySelector("#eco-stage").innerHTML = ""; hostRef.querySelector("#eco-summary").textContent = "调整参数后开始模拟。"; },
  });
  bindQuestion("eco-q", 0, "绿色植物通过光合作用制造有机物，是生态系统中的生产者。", "ecosystem");
  drawChart([{ plants: 100, herb: 30, pred: 8 }]);
}
