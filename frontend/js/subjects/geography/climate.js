import { loadJSON } from "../shared/data-loader.js";
import { toolHeader, bindActions, setFeedback, stage } from "../shared/tool-shell.js";

let hostRef = null;
let contextRef = null;
let climates = [];
let current = null;
let answered = false;

export async function renderClimate(host, ctx) {
  hostRef = host;
  contextRef = ctx;
  climates = await loadJSON("/data/subjects/geography/climates.json");
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "气候图表分析",
    subtitle: "读气温曲线和降水柱状图，判断气候类型与特征。数据为初中地理教学近似值。",
    actions: `<button class="btn btn-secondary" data-action="next">换一个城市</button>`,
  })}
  <div class="subject-grid">
    <section class="subject-panel">
      <div class="subject-quiz-meta"><span id="climate-prompt">正在读取气候资料…</span><span id="climate-score">0 / 0</span></div>
      ${stage({ id: "climate-stage", className: "is-canvas", body: `<svg id="climate-chart" class="subject-climate-chart" viewBox="0 0 720 320" role="img" aria-label="气温曲线和降水柱状图"></svg>` })}
      <div class="subject-toolbar" id="climate-options"></div>
      <div class="subject-feedback" id="climate-feedback" hidden></div>
    </section>
    <aside class="subject-panel">
      <h2>读图方法</h2>
      <ol><li>先看气温最高/最低月，判断温度带和季节。</li><li>再看降水柱状图，判断全年降水多少和季节分配。</li><li>把“气温 + 降水”组合成气候类型和气候特征。</li></ol>
      <div id="climate-answer" class="subject-math-readout">选择气候类型后显示解释。</div>
    </aside>
  </div>`;
  chooseCity();
  bindActions(host, { next: chooseCity });
}

export function cleanupClimate() {
  hostRef = null;
  contextRef = null;
  climates = [];
  current = null;
}

function chooseCity() {
  if (!hostRef || !climates.length) return;
  answered = false;
  current = climates[Math.floor(Math.random() * climates.length)];
  hostRef.querySelector("#climate-prompt").textContent = `${current.name}：判断气候类型`;
  hostRef.querySelector("#climate-answer").textContent = "先读图，再选择气候类型。";
  hostRef.querySelector("#climate-feedback").hidden = true;
  drawChart(current);
  const types = [...new Set(climates.map((item) => item.type))];
  hostRef.querySelector("#climate-options").innerHTML = types.map((type) => `<button class="btn btn-secondary" data-climate-type="${type}">${type}</button>`).join("");
  hostRef.querySelectorAll("[data-climate-type]").forEach((button) => {
    button.addEventListener("click", () => chooseType(button.dataset.climateType));
  });
}

function drawChart(data) {
  const node = hostRef.querySelector("#climate-chart");
  const width = 720; const height = 320; const left = 48; const right = 30; const top = 20; const bottom = 48;
  const plotW = width - left - right; const plotH = height - top - bottom;
  const minT = -25; const maxT = 40; const maxP = 300;
  const x = (index) => left + (index + 0.5) * plotW / 12;
  const yT = (value) => top + (maxT - value) / (maxT - minT) * plotH;
  const yP = (value) => top + plotH - (value / maxP) * plotH;
  const bars = data.precip.map((value, index) => `<rect x="${x(index) - 18}" y="${yP(value)}" width="36" height="${top + plotH - yP(value)}" rx="3" fill="var(--md-sys-color-secondary-container)"></rect>`).join("");
  const tempPoints = data.temp.map((value, index) => `${x(index)},${yT(value)}`).join(" ");
  const grid = [0, 10, 20, 30, 40].map((value) => `<line x1="${left}" y1="${yT(value)}" x2="${left + plotW}" y2="${yT(value)}" stroke="var(--md-sys-color-outline-variant)" stroke-width="1"></line><text x="4" y="${yT(value) + 4}" fill="var(--md-sys-color-on-surface-variant)" font-size="10">${value}°C</text>`).join("");
  const months = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"].map((month, index) => `<text x="${x(index)}" y="${height - 22}" text-anchor="middle" fill="var(--md-sys-color-on-surface-variant)" font-size="10">${month}月</text>`).join("");
  node.innerHTML = `<rect width="${width}" height="${height}" fill="var(--md-sys-color-surface)"></rect>${grid}${bars}<polyline points="${tempPoints}" fill="none" stroke="var(--md-sys-color-tertiary)" stroke-width="3"></polyline>${months}<text x="${left}" y="14" fill="var(--md-sys-color-on-surface-variant)" font-size="11">降水（mm，柱） · 气温（°C，线）</text>`;
}

function chooseType(type) {
  if (answered) return;
  answered = true;
  const right = type === current.type;
  const node = hostRef.querySelector("#climate-answer");
  node.innerHTML = `<p><strong>${right ? "判断正确。" : "再对照一下。"}</strong></p><p>${current.name}属于${current.type}。${current.feature}</p><p>气温最高月约 ${Math.max(...current.temp)}°C，最低月约 ${Math.min(...current.temp)}°C；年降水量约 ${current.precip.reduce((a, b) => a + b, 0)} mm。</p>`;
  setFeedback(hostRef, "#climate-feedback", right ? "已记录一次正确练习。" : `正确类型是 ${current.type}。`, right ? "success" : "warning");
  contextRef.recordAttempt({ subject: "geography", tool: "climate", correct: right ? 1 : 0, total: 1, detail: { city: current.name } });
  if (!right) {
    contextRef.addError({
      subject: "地理", question: `${current.name}的气候类型是什么？`, studentAnswer: type, correctAnswer: current.type,
      analysis: current.feature, knowledgePoints: ["气候类型", "气温曲线", "降水柱状图"], source: "subject-tool:climate",
    });
  }
}
