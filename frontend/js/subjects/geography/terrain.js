import { toolHeader, bindActions, setFeedback, stage } from "../shared/tool-shell.js";
import { escapeHTML } from "../../ui.js";

function fieldHeight(x, y) {
  // Synthetic teaching terrain: two hills, one valley and one steep scarp.
  const h1 = 120 * Math.exp(-((x - 30) ** 2 + (y - 28) ** 2) / 260);
  const h2 = 95 * Math.exp(-((x - 68) ** 2 + (y - 64) ** 2) / 300);
  const valley = -38 * Math.exp(-((x - 50) ** 2) / 180);
  const scarp = 55 * (1 / (1 + Math.exp(-(x - 72) / 2))) * Math.exp(-((y - 32) ** 2) / 420);
  return 30 + h1 + h2 + valley + scarp;
}

const PLACES = [
  { id: "A", x: 34, y: 29, type: "山脊", note: "等高线向海拔低处凸出，中心海拔高于两侧。" },
  { id: "B", x: 50, y: 44, type: "山谷", note: "等高线向海拔高处凸出，中心低于两侧，常有河流。" },
  { id: "C", x: 63, y: 49, type: "鞍部", note: "两个山顶之间的低地，等高线呈鞍形。" },
  { id: "D", x: 78, y: 34, type: "陡崖", note: "等高线密集甚至重合，坡度很陡。" },
];

let hostRef = null;
let contextRef = null;
let targetPlace = null;
let answered = false;

export function renderTerrain(host, ctx) {
  hostRef = host;
  contextRef = ctx;
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "等高线与地形判读",
    subtitle: "在等高线图上辨认山脊、山谷、鞍部和陡崖；切换剖面观察地势起伏。",
  })}
  <div class="subject-grid">
    <section class="subject-panel">
      <div class="subject-toolbar"><button class="btn btn-secondary" data-action="new">换一个地形点</button><button class="btn btn-secondary" data-action="profile">查看剖面</button></div>
      <div id="terrain-question" class="subject-quiz-meta"><span>正在生成等高线…</span><span id="terrain-score">0 / 0</span></div>
      ${stage({ id: "terrain-stage", className: "is-canvas", body: `<div id="terrain-map"></div><svg id="terrain-profile" class="subject-canvas" viewBox="0 0 700 180" aria-label="地形剖面"></svg>` })}
      <div class="subject-feedback" id="terrain-feedback" hidden></div>
    </section>
    <aside class="subject-panel">
      <h2>判读规则</h2>
      <ul>
        <li>等高线向高处凸出：山谷；向低处凸出：山脊。</li>
        <li>两山峰之间的低处：鞍部；等高线重合或极密：陡崖。</li>
        <li>等高线越密，坡度越陡。</li>
      </ul>
      <div id="terrain-answer" class="subject-math-readout">选择地形部位后查看解释。</div>
    </aside>
  </div>`;
  drawTerrain();
  bindActions(host, {
    new: () => { answered = false; chooseTarget(); drawTerrain(); },
    profile: () => { drawProfile(); setFeedback(host, "#terrain-feedback", "已显示从西到东的地形剖面。", "info"); },
  });
}

export function cleanupTerrain() {
  hostRef = null;
  contextRef = null;
}

function chooseTarget() {
  targetPlace = PLACES[Math.floor(Math.random() * PLACES.length)];
  hostRef.querySelector("#terrain-question span").textContent = `图中 ${targetPlace.id} 处的地形部位是？`;
  hostRef.querySelector("#terrain-answer").textContent = "请选择：山脊、山谷、鞍部或陡崖。";
  hostRef.querySelector("#terrain-feedback").hidden = true;
}

function drawTerrain() {
  if (!hostRef) return;
  if (!targetPlace) chooseTarget();
  const width = 700; const height = 420;
  const contours = [];
  const levels = [50, 70, 90, 110, 130, 150, 170, 190, 210];
  // Marching squares on a 20px grid.
  for (const level of levels) {
    const step = 20;
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const points = [];
        const corners = [
          [x, y, fieldHeight(x / 10, y / 10)], [x + step, y, fieldHeight((x + step) / 10, y / 10)],
          [x + step, y + step, fieldHeight((x + step) / 10, (y + step) / 10)], [x, y + step, fieldHeight(x / 10, (y + step) / 10)],
        ];
        for (let i = 0; i < 4; i++) {
          const a = corners[i]; const b = corners[(i + 1) % 4];
          if ((a[2] < level && b[2] >= level) || (b[2] < level && a[2] >= level)) {
            const t = (level - a[2]) / (b[2] - a[2]);
            points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
          }
        }
        if (points.length >= 2) contours.push(`<line x1="${points[0][0]}" y1="${points[0][1]}" x2="${points[1][0]}" y2="${points[1][1]}" stroke="var(--md-sys-color-primary)" stroke-width="${level % 40 === 10 ? 1.6 : 0.7}" opacity="0.5"></line>`);
        if (points.length === 4) contours.push(`<line x1="${points[2][0]}" y1="${points[2][1]}" x2="${points[3][0]}" y2="${points[3][1]}" stroke="var(--md-sys-color-primary)" stroke-width="0.7" opacity="0.5"></line>`);
      }
    }
  }
  const markers = PLACES.map((place) => `<g data-place="${place.id}" style="cursor:pointer">
    <circle cx="${place.x * 10}" cy="${place.y * 10}" r="14" fill="var(--md-sys-color-primary)" opacity="0.85"></circle>
    <text x="${place.x * 10}" y="${place.y * 10 + 5}" text-anchor="middle" fill="var(--md-sys-color-on-primary)" font-size="14" font-weight="700">${place.id}</text>
  </g>`).join("");
  hostRef.querySelector("#terrain-map").innerHTML = `<svg viewBox="0 0 700 420" class="subject-map-svg" role="img" aria-label="等高线地形图">
    <rect width="700" height="420" fill="var(--md-sys-color-surface)"></rect>${contours.join("")}
    <text x="12" y="18" fill="var(--md-sys-color-on-surface-variant)" font-size="12">等高线地形示意 · 单位：米</text>${markers}
  </svg>`;
  hostRef.querySelectorAll("[data-place]").forEach((node) => {
    node.addEventListener("click", () => {
      const place = PLACES.find((item) => item.id === node.dataset.place);
      if (!place || answered) return;
      answered = true;
      const right = place.id === targetPlace.id;
      const answer = hostRef.querySelector("#terrain-answer");
      answer.innerHTML = `<p><strong>${place.id} 处：${place.type}</strong></p><p>${place.note}</p>`;
      setFeedback(hostRef, "#terrain-feedback", right ? "判断正确。" : `你选的是 ${place.type}；题目问的是 ${targetPlace.id} 处。`, right ? "success" : "warning");
      contextRef.recordAttempt({ subject: "geography", tool: "terrain", correct: right ? 1 : 0, total: 1, detail: { target: targetPlace.id } });
      if (!right) contextRef.addError({ subject: "地理", question: `图中 ${targetPlace.id} 处的地形部位是什么？`, studentAnswer: place.type, correctAnswer: targetPlace.type, analysis: targetPlace.note, knowledgePoints: ["等高线", "地形判读"], source: "subject-tool:terrain" });
    });
  });
}

function drawProfile() {
  const node = hostRef?.querySelector("#terrain-profile");
  if (!node) return;
  const points = [];
  for (let x = 0; x <= 700; x += 10) {
    const y = fieldHeight(x / 10, 35);
    points.push(`${x},${180 - (y / 240) * 150}`);
  }
  node.innerHTML = `<rect width="700" height="180" fill="var(--md-sys-color-surface-container-low)"></rect><polyline points="${points.join(" ")}" fill="none" stroke="var(--md-sys-color-primary)" stroke-width="3"></polyline><line x1="0" y1="165" x2="700" y2="165" stroke="var(--md-sys-color-outline)" stroke-width="1"></line><text x="8" y="18" fill="var(--md-sys-color-on-surface-variant)" font-size="12">西 → 东地形剖面</text>`;
}

export { fieldHeight };
