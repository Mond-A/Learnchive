import { loadVendor } from "../shared/vendor-loader.js";
import { toolHeader, field, bindActions, setFeedback } from "../shared/tool-shell.js";

const HISTORY_KEY = "studyflow.math.calculator.v1";
let hostRef = null;
let history = [];

export async function renderCalculator(host, ctx) {
  await loadVendor("mathjs");
  hostRef = host;
  try { history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { history = []; }
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "数学计算器",
    subtitle: "Math.js 负责解析和计算。支持四则、分数、根式、幂、百分数和基础代数表达式。",
    actions: `<button class="btn btn-secondary" data-action="clear-history">清空记录</button>`,
  })}
  <div class="subject-grid">
    <section class="subject-panel">
      <div class="subject-calculator-display" id="calc-display">0</div>
      <label class="subject-field">
        <span>表达式</span>
        <input class="input" id="calc-input" value="1/2 + 1/3" autocomplete="off" spellcheck="false" placeholder="例如：2/3 + sqrt(16) 或 (a+b)^2">
      </label>
      <div class="subject-toolbar">
        <button class="btn btn-primary" data-action="calculate">计算</button>
        <button class="btn btn-secondary" data-action="example-fraction">分数示例</button>
        <button class="btn btn-secondary" data-action="example-root">根式示例</button>
        <button class="btn btn-secondary" data-action="example-percent">百分数示例</button>
        <button class="btn btn-secondary" data-action="example-algebra">代数示例</button>
      </div>
      <div class="subject-feedback" id="calc-feedback" hidden></div>
    </section>
    <section class="subject-panel">
      <h2>计算记录</h2>
      <div class="subject-calculator-history" id="calc-history"></div>
      <p class="field-hint">使用 * 表示乘法，^ 表示幂，sqrt() 表示平方根；百分数可写 20%。</p>
    </section>
  </div>`;
  renderHistory();
  bindActions(host, {
    calculate: () => calculate(),
    "clear-history": () => { history = []; renderHistory(); },
    "example-fraction": () => setInput("3/4 - 2/3"),
    "example-root": () => setInput("sqrt(50) + sqrt(18)"),
    "example-percent": () => setInput("120 * 15%"),
    "example-algebra": () => setInput("(x + 2)^2"),
  });
  host.querySelector("#calc-input").addEventListener("keydown", (event) => {
    if (event.key === "Enter") calculate();
  });
}

function setInput(value) {
  hostRef.querySelector("#calc-input").value = value;
  calculate();
}

function calculate() {
  const input = hostRef.querySelector("#calc-input").value.trim();
  const display = hostRef.querySelector("#calc-display");
  if (!input) return;
  try {
    if (/[;{}]/.test(input)) throw new Error("表达式包含不允许的字符");
    const value = math.evaluate(input);
    const formatted = math.format(value, { precision: 12 });
    display.textContent = formatted;
    let exact = formatted;
    try {
      const numeric = Number(value);
      if (Number.isFinite(numeric)) {
        const ratio = math.format(numeric, { fraction: "ratio" });
        if (ratio && ratio !== String(numeric)) exact = ratio;
      }
    } catch { /* ratio display is optional */ }
    history.unshift({ input, value: exact, at: new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) });
    history = history.slice(0, 12);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    renderHistory();
    setFeedback(hostRef, "#calc-feedback", "计算完成。", "success");
  } catch (error) {
    display.textContent = "—";
    setFeedback(hostRef, "#calc-feedback", `无法计算：${error.message}`, "error");
  }
}

function renderHistory() {
  const node = hostRef?.querySelector("#calc-history");
  if (!node) return;
  node.innerHTML = history.length
    ? history.map((item) => `<div><span>${escape(item.input)}</span><strong> = ${escape(item.value)}</strong><small> · ${escape(item.at)}</small></div>`).join("")
    : `<p class="muted">还没有计算记录。</p>`;
}

function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

export function cleanupCalculator() {
  hostRef = null;
}
