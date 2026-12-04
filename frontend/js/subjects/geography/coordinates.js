import { loadJSON } from "../shared/data-loader.js";
import { toolHeader, bindActions, setFeedback, stage } from "../shared/tool-shell.js";
import { escapeHTML } from "../../ui.js";

let hostRef = null;
let contextRef = null;
let features = [];

const BOUNDS = [-180, -60, 180, 85];
const BOX = [0, 0, 1000, 520];

function project(lon, lat) {
  return [((lon - BOUNDS[0]) / (BOUNDS[2] - BOUNDS[0])) * BOX[2], ((BOUNDS[3] - lat) / (BOUNDS[3] - BOUNDS[1])) * BOX[3]];
}

function pathRing(ring) {
  return ring.map((point, index) => {
    const [x, y] = project(point[0], point[1]);
    return `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ") + " Z";
}

function pathGeometry(geometry) {
  if (geometry.type === "Polygon") return geometry.coordinates.map(pathRing).join(" ");
  if (geometry.type === "MultiPolygon") return geometry.coordinates.flatMap((poly) => poly.map(pathRing)).join(" ");
  return "";
}

export async function renderCoordinates(host, ctx) {
  hostRef = host;
  contextRef = ctx;
  const data = await loadJSON("/data/subjects/geography/world.geojson");
  features = data.features;
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "经纬度定位",
    subtitle: "读取经纬网，判断半球和温度带，并在地图上定位。地图为 Natural Earth 公共领域教学示意。",
    actions: `<button class="btn btn-secondary" data-action="next">换一个坐标</button>`,
  })}
  <div class="subject-grid">
    <section class="subject-panel">
      <div class="subject-quiz-meta"><span id="coord-prompt">读图并定位</span><span id="coord-feedback-label"></span></div>
      ${stage({ id: "coordinate-stage", className: "is-canvas", body: `<div id="coordinate-map"></div>` })}
      <div class="subject-grid">
        <label class="subject-field"><span>纬度（-90 到 90）</span><input class="input" id="coord-lat" type="number" min="-90" max="90" value="30" step="0.1"></label>
        <label class="subject-field"><span>经度（-180 到 180）</span><input class="input" id="coord-lon" type="number" min="-180" max="180" value="110" step="0.1"></label>
      </div>
      <div class="subject-toolbar"><button class="btn btn-primary" data-action="check">检查定位</button><button class="btn btn-secondary" data-action="read">读取当前经纬度</button></div>
      <div class="subject-feedback" id="coord-feedback" hidden></div>
    </section>
    <aside class="subject-panel">
      <h2>经纬网规则</h2>
      <ul><li>纬度向北增大为北纬（N），向南为南纬（S）。</li><li>经度向东增大为东经（E），向西为西经（W）。</li><li>0°–23.5° 为热带，23.5°–66.5° 为温带，66.5°–90° 为寒带。</li><li>赤道划分南北半球；20°W 和 160°E 划分东西半球。</li></ul>
      <div id="coord-answer" class="subject-math-readout">点击地图设置一个定位点。</div>
    </aside>
  </div>`;
  drawMap();
  chooseTarget();
  bindActions(host, {
    next: chooseTarget,
    check: () => check(),
    read: () => readCurrent(),
  });
  hostRef.querySelector("#coordinate-map").addEventListener("click", (event) => {
    const svg = event.currentTarget.querySelector("svg");
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * BOX[2];
    const y = (event.clientY - rect.top) / rect.height * BOX[3];
    const lon = BOUNDS[0] + (x / BOX[2]) * (BOUNDS[2] - BOUNDS[0]);
    const lat = BOUNDS[3] - (y / BOX[3]) * (BOUNDS[3] - BOUNDS[1]);
    hostRef.querySelector("#coord-lat").value = lat.toFixed(1);
    hostRef.querySelector("#coord-lon").value = lon.toFixed(1);
    markPoint(lat, lon, true);
    readCurrent();
  });
}

export function cleanupCoordinates() {
  hostRef = null;
  contextRef = null;
  features = [];
}

let target = null;

function drawMap() {
  const paths = features.map((feature) => `<path d="${pathGeometry(feature.geometry)}" fill="var(--md-sys-color-surface-container-high)" stroke="var(--md-sys-color-outline-variant)" stroke-width="0.6"></path>`).join("");
  const grid = [];
  for (let lon = -180; lon <= 180; lon += 30) {
    const [x] = project(lon, 0);
    grid.push(`<line x1="${x}" y1="0" x2="${x}" y2="${BOX[3]}" stroke="var(--md-sys-color-outline-variant)" stroke-width="0.7" opacity="0.5"></line><text x="${x + 3}" y="16" fill="var(--md-sys-color-on-surface-variant)" font-size="9">${lon}°</text>`);
  }
  for (let lat = -60; lat <= 80; lat += 20) {
    const [, y] = project(0, lat);
    grid.push(`<line x1="0" y1="${y}" x2="${BOX[2]}" y2="${y}" stroke="var(--md-sys-color-outline-variant)" stroke-width="0.7" opacity="0.5"></line><text x="4" y="${y - 3}" fill="var(--md-sys-color-on-surface-variant)" font-size="9">${lat}°</text>`);
  }
  hostRef.querySelector("#coordinate-map").innerHTML = `<svg viewBox="0 0 1000 520" class="subject-map-svg" role="img" aria-label="世界经纬网">${paths}${grid.join("")}<circle id="coord-point" r="0" fill="var(--md-sys-color-error)"></circle></svg>`;
}

function chooseTarget() {
  target = { lat: Math.round((Math.random() * 100 - 50) * 10) / 10, lon: Math.round((Math.random() * 300 - 150) * 10) / 10 };
  hostRef.querySelector("#coord-prompt").textContent = `目标：${formatLat(target.lat)}，${formatLon(target.lon)}。在地图上点击大致位置，或输入坐标。`;
  hostRef.querySelector("#coord-answer").textContent = "目标坐标已给出。";
  hostRef.querySelector("#coord-feedback").hidden = true;
  markPoint(target.lat, target.lon, false, true);
}

function markPoint(lat, lon, user = false, targetPoint = false) {
  const circle = hostRef.querySelector("#coord-point");
  if (!circle) return;
  const [x, y] = project(lon, lat);
  circle.setAttribute("cx", x);
  circle.setAttribute("cy", y);
  circle.setAttribute("r", targetPoint ? "7" : "9");
  circle.setAttribute("fill", targetPoint ? "var(--md-sys-color-tertiary)" : "var(--md-sys-color-error)");
}

function formatLat(lat) { return `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"}`; }
function formatLon(lon) { return `${Math.abs(lon).toFixed(1)}°${lon >= 0 ? "E" : "W"}`; }
function hemisphere(lat, lon) {
  return `${lat >= 0 ? "北" : "南"}半球、${lon >= -20 && lon < 160 ? "东" : "西"}半球`;
}
function zone(lat) {
  const abs = Math.abs(lat);
  return abs < 23.5 ? "热带" : abs < 66.5 ? "温带" : "寒带";
}

function readCurrent() {
  const lat = Number(hostRef.querySelector("#coord-lat").value);
  const lon = Number(hostRef.querySelector("#coord-lon").value);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  markPoint(lat, lon, true);
  hostRef.querySelector("#coord-answer").textContent = `当前点：${formatLat(lat)}，${formatLon(lon)}；${hemisphere(lat, lon)}，${zone(lat)}。`;
}

function check() {
  const lat = Number(hostRef.querySelector("#coord-lat").value);
  const lon = Number(hostRef.querySelector("#coord-lon").value);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    setFeedback(hostRef, "#coord-feedback", "请输入有效坐标。", "error");
    return;
  }
  const distance = Math.hypot(lat - target.lat, lon - target.lon);
  const right = distance <= 6;
  setFeedback(hostRef, "#coord-feedback", right ? `定位接近目标（误差约 ${distance.toFixed(1)}°）。` : `离目标还差约 ${distance.toFixed(1)}°，看看经纬度范围。`, right ? "success" : "warning");
  hostRef.querySelector("#coord-feedback-label").textContent = right ? "定位正确" : "继续调整";
  contextRef.recordAttempt({ subject: "geography", tool: "coordinates", correct: right ? 1 : 0, total: 1, detail: { target, answer: { lat, lon } } });
  if (!right) {
    contextRef.addError({
      subject: "地理", question: `在地图上定位 ${formatLat(target.lat)}，${formatLon(target.lon)}`, studentAnswer: `${formatLat(lat)}，${formatLon(lon)}`, correctAnswer: `${formatLat(target.lat)}，${formatLon(target.lon)}`,
      analysis: "经纬度定位题：先判断南北纬/东西经，再在网格中定位。", knowledgePoints: ["经纬网", "半球", "温度带"], source: "subject-tool:coordinates",
    });
  }
}

export { escapeHTML };
