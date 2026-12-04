import { loadVendor } from "../shared/vendor-loader.js";
import { toolHeader, stage, field, bindActions, setFeedback } from "../shared/tool-shell.js";

let board = null;
let hostRef = null;
let expressions = ["a*x^2 + b*x + c", ""];

function cssVar(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

export async function renderFunctions(host, ctx) {
  await Promise.all([loadVendor("jsxgraph"), loadVendor("mathjs")]);
  hostRef = host;
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "函数实验室",
    subtitle: "输入表达式并调整参数。坐标、图像和交点由 JSXGraph 绘制，表达式由 Math.js 解析。",
    actions: `<button class="btn btn-secondary" data-action="draw">重绘</button><button class="btn btn-secondary" data-action="reset">重置参数</button>`,
  })}
  <div class="subject-grid subject-function-layout">
    <section class="subject-panel">
      <h2>函数表达式</h2>
      <div class="subject-grid">
        ${field({ label: "函数 1 · f(x)", id: "fn-1", value: expressions[0], hint: "支持 x、a、b、c；例如 a*x^2+b*x+c" })}
        ${field({ label: "函数 2 · g(x)（可选）", id: "fn-2", value: expressions[1], hint: "留空则只绘制函数 1" })}
      </div>
      <div class="subject-grid cols-3">
        ${field({ label: "参数 a", id: "fn-a", type: "number", value: 1, step: 0.1 })}
        ${field({ label: "参数 b", id: "fn-b", type: "number", value: 0, step: 0.1 })}
        ${field({ label: "参数 c", id: "fn-c", type: "number", value: -2, step: 0.1 })}
      </div>
      <div class="subject-toolbar">
        <button class="btn btn-primary" data-action="draw">绘制函数</button>
        <button class="btn btn-secondary" data-action="preset-linear">一次函数</button>
        <button class="btn btn-secondary" data-action="preset-inverse">反比例函数</button>
        <button class="btn btn-secondary" data-action="preset-quadratic">二次函数</button>
      </div>
      <div class="subject-feedback" id="fn-feedback" hidden></div>
    </section>
    <section class="subject-panel">
      <h2>观察</h2>
      <div class="subject-math-readout" id="fn-readout">输入表达式后绘制。</div>
    </section>
  </div>
  ${stage({ id: "function-stage", body: `<div id="function-board" class="subject-jxg-board"></div>` })}
  ${ctx.subject ? "" : ""}`;
  bindDraw(host);
  buildBoard();
}

function values(host) {
  const read = (id) => Number(host.querySelector(`#${id}`)?.value) || 0;
  return { a: read("fn-a"), b: read("fn-b"), c: read("fn-c") };
}

function makeFunction(expression, vars) {
  const compiled = math.compile(expression);
  return (x) => {
    const value = compiled.evaluate({ x, ...vars });
    return Number.isFinite(Number(value)) ? Number(value) : NaN;
  };
}

function buildBoard() {
  if (board) {
    try { JXG.JSXGraph.freeBoard(board); } catch { /* noop */ }
  }
  const boardEl = hostRef.querySelector("#function-board");
  if (!boardEl) return;
  boardEl.innerHTML = "";
  board = JXG.JSXGraph.initBoard("function-board", {
    boundingbox: [-10, 10, 10, -10],
    axis: {
      strokeColor: cssVar("--md-sys-color-outline", "#777680"),
      ticks: { strokeColor: cssVar("--md-sys-color-outline", "#777680") },
      labels: { color: cssVar("--md-sys-color-on-surface", "#1b1b21") },
    },
    grid: { strokeColor: cssVar("--md-sys-color-outline-variant", "#c7c5d0") },
    showNavigation: false, showCopyright: false, keepAspectRatio: true,
  });
  drawFunctions();
}

function drawFunctions() {
  if (!hostRef || !board) return;
  const f1 = hostRef.querySelector("#fn-1").value.trim();
  const f2 = hostRef.querySelector("#fn-2").value.trim();
  expressions = [f1, f2];
  const vars = values(hostRef);
  const readout = hostRef.querySelector("#fn-readout");
  try {
    const fn1 = makeFunction(f1, vars);
    const graph1 = board.create("functiongraph", [fn1], {
      strokeColor: cssVar("--md-sys-color-primary", "#3f51c9"),
      strokeWidth: 3,
      name: "f(x)",
      withLabel: true,
      label: { color: cssVar("--md-sys-color-on-surface", "#1b1b21") },
    });
    let graph2 = null;
    if (f2) {
      const fn2 = makeFunction(f2, vars);
      graph2 = board.create("functiongraph", [fn2], {
        strokeColor: cssVar("--md-sys-color-secondary", "#00696b"),
        strokeWidth: 3,
        name: "g(x)",
        withLabel: true,
        label: { color: cssVar("--md-sys-color-on-surface", "#1b1b21") },
      });
    }
    const lines = [`f(x) = ${f1}`, `a=${vars.a}, b=${vars.b}, c=${vars.c}`];
    if (f2) lines.push(`g(x) = ${f2}`);
    if (graph2) {
      try {
        const intersection = board.create("intersection", [graph1, graph2, 0], {
          name: "交点", size: 4, fillColor: cssVar("--md-sys-color-tertiary", "#8b5000"),
          strokeColor: cssVar("--md-sys-color-tertiary", "#8b5000"), withLabel: true,
          label: { color: cssVar("--md-sys-color-on-surface", "#1b1b21") },
        });
        if (intersection) lines.push("已尝试标出两函数交点（无交点时不会显示）。");
      } catch {
        lines.push("两函数当前没有可显示的交点。");
      }
    }
    if (f1.includes("x^2") || f1.includes("x²")) {
      lines.push("二次函数：观察开口方向、对称轴和顶点。");
    }
    readout.innerHTML = lines.map((line) => `<div>${line}</div>`).join("");
    setFeedback(hostRef, "#fn-feedback", "图像已更新。拖动/修改参数后重新绘制。", "success");
  } catch (error) {
    setFeedback(hostRef, "#fn-feedback", `表达式无法解析：${error.message}`, "error");
    readout.textContent = "请检查表达式，使用 * 表示乘法，^ 表示幂。";
  }
}

function bindDraw(host) {
  bindActions(host, {
    draw: drawFunctions,
    reset: () => {
      host.querySelector("#fn-a").value = "1";
      host.querySelector("#fn-b").value = "0";
      host.querySelector("#fn-c").value = "-2";
      drawFunctions();
    },
    "preset-linear": () => {
      host.querySelector("#fn-1").value = "a*x + b";
      host.querySelector("#fn-2").value = "";
      host.querySelector("#fn-a").value = "2";
      host.querySelector("#fn-b").value = "-1";
      drawFunctions();
    },
    "preset-inverse": () => {
      host.querySelector("#fn-1").value = "a/x";
      host.querySelector("#fn-2").value = "";
      host.querySelector("#fn-a").value = "6";
      drawFunctions();
    },
    "preset-quadratic": () => {
      host.querySelector("#fn-1").value = "a*x^2 + b*x + c";
      host.querySelector("#fn-2").value = "";
      host.querySelector("#fn-a").value = "1";
      host.querySelector("#fn-b").value = "-2";
      host.querySelector("#fn-c").value = "-3";
      drawFunctions();
    },
  });
  host.querySelector("#fn-1").addEventListener("input", () => { /* draw on button */ });
}

export function cleanupFunctions() {
  if (board) {
    try { JXG.JSXGraph.freeBoard(board); } catch { /* noop */ }
  }
  board = null;
  hostRef = null;
}
