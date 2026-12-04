import { loadVendor } from "../shared/vendor-loader.js";
import { toolHeader, toolbar, stage, feedback, bindActions, setFeedback } from "../shared/tool-shell.js";

const STORAGE_KEY = "studyflow.math.geometry.v1";

const DEFAULT_STATE = {
  points: [
    { name: "A", x: -4, y: -2 },
    { name: "B", x: 3, y: -2 },
    { name: "C", x: 0, y: 3 },
  ],
  objects: [
    { kind: "segment", a: 0, b: 1, name: "AB" },
    { kind: "segment", a: 1, b: 2, name: "BC" },
    { kind: "segment", a: 2, b: 0, name: "CA" },
    { kind: "angle", a: 0, b: 1, c: 2, name: "∠ABC" },
  ],
};

let board = null;
let pointObjects = [];
let model = null;
let hostRef = null;

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function cssVar(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function readSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && Array.isArray(saved.points) && Array.isArray(saved.objects)) return saved;
  } catch {
    // Ignore malformed local practice state.
  }
  return null;
}

export async function renderGeometry(host, ctx) {
  await loadVendor("jsxgraph");
  hostRef = host;
  model = readSaved() || deepClone(DEFAULT_STATE);
  host.innerHTML = `${toolHeader({
    subject: ctx.subject,
    tool: ctx.tool,
    title: "动态几何画板",
    subtitle: "拖动顶点，观察线段长度、角度和图形关系。画板使用 JSXGraph MIT 版本。",
    actions: `<button class="btn btn-secondary" data-action="save">保存状态</button><button class="btn btn-secondary" data-action="load">恢复保存</button>`,
  })}
  <div class="subject-math-layout">
    <section>${stage({ id: "geometry-stage", body: `<div id="geometry-board" class="subject-jxg-board"></div>` })}</section>
    <aside class="subject-math-side">
      ${toolbar([
        { action: "point", label: "点", icon: "circle" },
        { action: "segment", label: "线段", icon: "minus" },
        { action: "line", label: "直线", icon: "move-horizontal" },
        { action: "ray", label: "射线", icon: "arrow-right" },
        { action: "circle", label: "圆", icon: "circle-dashed" },
        { action: "triangle", label: "三角形", icon: "triangle" },
        { action: "angle", label: "角", icon: "protractor" },
        { action: "delete", label: "删除", icon: "trash-2" },
        { action: "reset", label: "重置", icon: "rotate-ccw" },
      ])}
      <div class="subject-panel">
        <h3>测量与关系</h3>
        <div class="subject-math-readout" id="geometry-readout"></div>
      </div>
      <div class="subject-feedback" id="geometry-feedback" hidden></div>
      <p class="field-hint">拖动带名字的点；改变后点击“保存状态”，下次可恢复。</p>
    </aside>
  </div>`;
  createBoard();
  bindActions(host, {
    point: () => addPoint(),
    segment: () => addLinear("segment"),
    line: () => addLinear("line"),
    ray: () => addLinear("ray"),
    circle: () => addCircle(),
    triangle: () => addTriangle(),
    angle: () => addAngle(),
    delete: () => deleteLast(),
    reset: () => {
      model = deepClone(DEFAULT_STATE);
      createBoard();
      setFeedback(host, "#geometry-feedback", "已重置为默认三角形。", "info");
    },
    save: () => saveState(),
    load: () => {
      const saved = readSaved();
      if (!saved) {
        setFeedback(host, "#geometry-feedback", "还没有保存的练习状态。", "warning");
        return;
      }
      model = saved;
      createBoard();
      setFeedback(host, "#geometry-feedback", "已恢复保存的图形。", "success");
    },
  });
}

function createBoard() {
  if (!hostRef) return;
  const container = hostRef.querySelector("#geometry-board");
  if (!container) return;
  if (board) {
    try { JXG.JSXGraph.freeBoard(board); } catch { /* already gone */ }
  }
  container.innerHTML = "";
  board = JXG.JSXGraph.initBoard("geometry-board", {
    boundingbox: [-7, 7, 7, -7],
    axis: {
      strokeColor: cssVar("--md-sys-color-outline", "#777680"),
      ticks: { strokeColor: cssVar("--md-sys-color-outline", "#777680") },
      labels: { color: cssVar("--md-sys-color-on-surface", "#1b1b21") },
    },
    grid: { strokeColor: cssVar("--md-sys-color-outline-variant", "#c7c5d0") },
    showNavigation: false,
    showCopyright: false,
    pan: { enabled: false },
    zoom: { enabled: false },
    keepAspectRatio: true,
  });
  pointObjects = model.points.map((point, index) => board.create("point", [point.x, point.y], {
    name: point.name,
    size: 5,
    face: "circle",
    fixed: false,
    highlight: true,
    showInfobox: false,
    label: { offset: [6, 6], color: cssVar("--md-sys-color-on-surface", "#1b1b21") },
    snapToGrid: false,
    onDrag() {
      model.points[index].x = this.X();
      model.points[index].y = this.Y();
      updateReadout();
    },
  }));
  model.objects.forEach((object) => createObject(object));
  board.on("update", updateReadout);
  updateReadout();
}

function createObject(object) {
  const p = (index) => pointObjects[index];
  if (!p(object.a) || (object.b !== undefined && !p(object.b))) return;
  try {
    if (object.kind === "segment") {
      board.create("segment", [p(object.a), p(object.b)], { name: object.name, withLabel: true, label: { offset: [0, 8] } });
    } else if (object.kind === "line") {
      board.create("line", [p(object.a), p(object.b)], { name: object.name, withLabel: true });
    } else if (object.kind === "ray") {
      board.create("ray", [p(object.a), p(object.b)], { name: object.name, withLabel: true });
    } else if (object.kind === "circle") {
      const a = p(object.a);
      const b = p(object.b);
      board.create("circle", [a, a.Dist(b)], { name: object.name, withLabel: true, strokeColor: cssVar("--md-sys-color-primary", "#3f51c9") });
    } else if (object.kind === "angle") {
      board.create("angle", [p(object.a), p(object.b), p(object.c)], {
        name: object.name,
        radius: 0.75,
        withLabel: true,
        fillColor: cssVar("--md-sys-color-tertiary-container", "#ffddb0"),
        strokeColor: cssVar("--md-sys-color-tertiary", "#8b5000"),
      });
    }
  } catch (error) {
    console.warn("Geometry object skipped", object, error);
  }
}

function nextPointName() {
  const used = new Set(model.points.map((point) => point.name));
  for (let code = 65; code <= 90; code++) {
    const name = String.fromCharCode(code);
    if (!used.has(name)) return name;
  }
  return `P${model.points.length + 1}`;
}

function addPoint(x = (Math.random() * 8 - 4), y = (Math.random() * 8 - 4)) {
  const point = { name: nextPointName(), x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  model.points.push(point);
  const index = model.points.length - 1;
  pointObjects.push(board.create("point", [point.x, point.y], {
    name: point.name, size: 5, face: "circle", fixed: false, showInfobox: false,
    label: { offset: [6, 6] },
    onDrag() { model.points[index].x = this.X(); model.points[index].y = this.Y(); updateReadout(); },
  }));
  updateReadout();
  setFeedback(hostRef, "#geometry-feedback", `已添加点 ${point.name}。`, "success");
}

function addLinear(kind) {
  if (model.points.length < 2) {
    setFeedback(hostRef, "#geometry-feedback", "至少需要两个点。先添加点。", "warning");
    return;
  }
  const a = model.points.length - 2;
  const b = model.points.length - 1;
  const object = { kind, a, b, name: kind === "segment" ? "线段" : kind === "line" ? "直线" : "射线" };
  model.objects.push(object);
  createObject(object);
  updateReadout();
}

function addCircle() {
  if (model.points.length < 2) {
    setFeedback(hostRef, "#geometry-feedback", "圆需要一个圆心和圆上一点。", "warning");
    return;
  }
  const object = { kind: "circle", a: model.points.length - 2, b: model.points.length - 1, name: "圆" };
  model.objects.push(object);
  createObject(object);
  updateReadout();
}

function addTriangle() {
  if (model.points.length < 3) {
    setFeedback(hostRef, "#geometry-feedback", "三角形需要三个点。", "warning");
    return;
  }
  const [a, b, c] = [model.points.length - 3, model.points.length - 2, model.points.length - 1];
  [["AB", a, b], ["BC", b, c], ["CA", c, a]].forEach(([name, start, end]) => {
    const object = { kind: "segment", a: start, b: end, name };
    model.objects.push(object);
    createObject(object);
  });
  updateReadout();
}

function addAngle() {
  if (model.points.length < 3) {
    setFeedback(hostRef, "#geometry-feedback", "角需要三个点：顶点在中间。", "warning");
    return;
  }
  const object = { kind: "angle", a: model.points.length - 3, b: model.points.length - 2, c: model.points.length - 1, name: "角" };
  model.objects.push(object);
  createObject(object);
  updateReadout();
}

function deleteLast() {
  if (!model.objects.length) {
    setFeedback(hostRef, "#geometry-feedback", "没有可删除的图形对象。", "info");
    return;
  }
  model.objects.pop();
  createBoard();
  setFeedback(hostRef, "#geometry-feedback", "已删除最后一个图形对象。", "info");
}

function updateReadout() {
  if (!hostRef) return;
  const readout = hostRef.querySelector("#geometry-readout");
  if (!readout) return;
  const lengths = model.objects
    .filter((object) => object.kind === "segment")
    .map((object) => {
      const a = model.points[object.a];
      const b = model.points[object.b];
      return `${object.name || `${a.name}${b.name}`} = ${Math.hypot(b.x - a.x, b.y - a.y).toFixed(2)}`;
    });
  const angles = model.objects
    .filter((object) => object.kind === "angle")
    .map((object) => {
      const [a, b, c] = [model.points[object.a], model.points[object.b], model.points[object.c]];
      const a1 = Math.atan2(a.y - b.y, a.x - b.x);
      const a2 = Math.atan2(c.y - b.y, c.x - b.x);
      let degrees = Math.abs((a1 - a2) * 180 / Math.PI);
      if (degrees > 180) degrees = 360 - degrees;
      return `${object.name || "角"} = ${degrees.toFixed(1)}°`;
    });
  readout.innerHTML = [...lengths, ...angles].map((line) => `<div>${line}</div>`).join("") || "添加线段、圆或角后，这里会显示测量值。";
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(model));
    setFeedback(hostRef, "#geometry-feedback", "练习状态已保存到当前浏览器。", "success");
  } catch {
    setFeedback(hostRef, "#geometry-feedback", "浏览器存储不可用，未保存。", "error");
  }
}

export function cleanupGeometry() {
  if (board) {
    try { JXG.JSXGraph.freeBoard(board); } catch { /* noop */ }
  }
  board = null;
  pointObjects = [];
  hostRef = null;
  model = null;
}
