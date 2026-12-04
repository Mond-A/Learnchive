import { toolHeader, field, bindActions, setFeedback, metric } from "../shared/tool-shell.js";

let hostRef = null;
let contextRef = null;

function fmt(value) {
  if (!Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 1e6) / 1e6;
  return String(rounded);
}

function solveLinear(a, b) {
  if (a === 0 && b === 0) return { status: "infinite", steps: ["a = 0 且 b = 0，等式对任意 x 成立。"], roots: [] };
  if (a === 0) return { status: "none", steps: ["a = 0，方程变成 b = 0；当前 b ≠ 0，所以无解。"], roots: [] };
  const root = -b / a;
  return {
    status: "solved",
    roots: [root],
    steps: [`把常数项移到右边：${fmt(a)}x = ${fmt(-b)}`, `两边同时除以 ${fmt(a)}：x = ${fmt(root)}`, "代回原方程检验。"],
  };
}

function solveQuadratic(a, b, c) {
  if (a === 0) return solveLinear(b, c);
  const delta = b * b - 4 * a * c;
  const steps = [`判别式 Δ = b² - 4ac = (${fmt(b)})² - 4×(${fmt(a)})×(${fmt(c)}) = ${fmt(delta)}`];
  if (delta < 0) {
    steps.push("Δ < 0，方程在实数范围内无解。");
    return { status: "none", roots: [], delta, steps };
  }
  const root1 = (-b + Math.sqrt(delta)) / (2 * a);
  const root2 = (-b - Math.sqrt(delta)) / (2 * a);
  steps.push(`求根公式：x = (-b ± √Δ) / 2a`);
  steps.push(`x₁ = (${fmt(-b)} + √${fmt(delta)}) / ${fmt(2 * a)} = ${fmt(root1)}`);
  if (delta === 0) {
    steps.push("Δ = 0，方程有两个相等的实数根。");
    return { status: "solved", roots: [root1], delta, steps };
  }
  steps.push(`x₂ = (${fmt(-b)} - √${fmt(delta)}) / ${fmt(2 * a)} = ${fmt(root2)}`);
  return { status: "solved", roots: [root1, root2], delta, steps };
}

export function renderEquations(host, ctx) {
  hostRef = host;
  contextRef = ctx;
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "方程工具",
    subtitle: "支持一元一次与一元二次方程。计算和判别式由本地代码完成，AI 只负责解释。",
    actions: `<button class="btn btn-secondary" data-action="add-error">加入错题本</button>`,
  })}
  <div class="subject-grid">
    <section class="subject-panel">
      <h2>输入方程</h2>
      <label class="subject-field"><span>方程类型</span>
        <select class="input" id="eq-degree">
          <option value="linear">一元一次：ax + b = 0</option>
          <option value="quadratic">一元二次：ax² + bx + c = 0</option>
        </select>
      </label>
      <div class="subject-grid cols-3">
        ${field({ label: "a", id: "eq-a", type: "number", value: 1, step: "any" })}
        ${field({ label: "b", id: "eq-b", type: "number", value: -3, step: "any" })}
        ${field({ label: "c（二次项）", id: "eq-c", type: "number", value: 2, step: "any" })}
      </div>
      <div class="subject-toolbar">
        <button class="btn btn-primary" data-action="solve">求解并显示步骤</button>
        <button class="btn btn-secondary" data-action="example-linear">一次示例</button>
        <button class="btn btn-secondary" data-action="example-quadratic">二次示例</button>
      </div>
      <div class="subject-feedback" id="eq-feedback" hidden></div>
      <div class="subject-ai-result" id="eq-ai-result" hidden></div>
    </section>
    <section class="subject-panel">
      <h2>结果</h2>
      <div class="subject-metrics">
        ${metric("状态", "待输入", "primary")}
        ${metric("实数根", "—")}
        ${metric("判别式", "—")}
      </div>
      <div class="subject-math-readout" id="eq-result">输入系数后求解。</div>
    </section>
  </div>`;
  host.querySelector("#eq-degree").addEventListener("change", () => {
    const quadratic = host.querySelector("#eq-degree").value === "quadratic";
    host.querySelector("#eq-c").closest(".subject-field").hidden = !quadratic;
  });
  bindActions(host, {
    solve: () => solve(),
    "example-linear": () => { host.querySelector("#eq-degree").value = "linear"; host.querySelector("#eq-a").value = "2"; host.querySelector("#eq-b").value = "-6"; host.querySelector("#eq-c").closest(".subject-field").hidden = true; solve(); },
    "example-quadratic": () => { host.querySelector("#eq-degree").value = "quadratic"; host.querySelector("#eq-a").value = "1"; host.querySelector("#eq-b").value = "-3"; host.querySelector("#eq-c").value = "2"; host.querySelector("#eq-c").closest(".subject-field").hidden = false; solve(); },
    "add-error": () => addToError(),
  });
  host.querySelector("#eq-c").closest(".subject-field").hidden = true;
}

function readNumbers() {
  const a = Number(hostRef.querySelector("#eq-a").value);
  const b = Number(hostRef.querySelector("#eq-b").value);
  const c = Number(hostRef.querySelector("#eq-c").value);
  return { a, b, c, degree: hostRef.querySelector("#eq-degree").value };
}

function solve() {
  const { a, b, c, degree } = readNumbers();
  if (![a, b, c].every(Number.isFinite)) {
    setFeedback(hostRef, "#eq-feedback", "系数必须是有效数字。", "error");
    return;
  }
  const result = degree === "quadratic" ? solveQuadratic(a, b, c) : solveLinear(a, b);
  const resultNode = hostRef.querySelector("#eq-result");
  resultNode.innerHTML = `
    <p><strong>${result.status === "solved" ? "解：" : result.status === "none" ? "无实数解" : "有无数个解"}</strong></p>
    <div>${result.roots.length ? result.roots.map((root, index) => `x${result.roots.length > 1 ? index + 1 : ""} = ${fmt(root)}`).join("； ") : ""}</div>
    <ol>${result.steps.map((step) => `<li>${step}</li>`).join("")}</ol>`;
  const metrics = hostRef.querySelectorAll(".subject-metric strong");
  if (metrics.length >= 3) {
    metrics[0].textContent = result.status === "solved" ? "已求解" : result.status === "none" ? "无解" : "恒等";
    metrics[1].textContent = result.roots.length ? result.roots.map(fmt).join(" / ") : "—";
    metrics[2].textContent = result.delta === undefined ? "—" : fmt(result.delta);
  }
  setFeedback(hostRef, "#eq-feedback", "求解完成；请把结果代回原方程检验。", "success");
  contextRef.recordAttempt({ subject: "math", tool: "equations", correct: 1, total: 1, detail: { degree, a, b, c, roots: result.roots } });
}

function addToError() {
  const { a, b, c, degree } = readNumbers();
  const question = degree === "quadratic" ? `${fmt(a)}x² + ${fmt(b)}x + ${fmt(c)} = 0` : `${fmt(a)}x + ${fmt(b)} = 0`;
  const result = degree === "quadratic" ? solveQuadratic(a, b, c) : solveLinear(a, b);
  contextRef.addError({
    subject: "数学",
    question,
    studentAnswer: "（请补充自己的解题过程）",
    correctAnswer: result.roots.map(fmt).join("，") || (result.status === "none" ? "无实数解" : "任意实数"),
    analysis: result.steps.join("；"),
    knowledgePoints: ["方程", degree === "quadratic" ? "一元二次方程" : "一元一次方程"],
    source: "subject-tool:equations",
  });
}

export function cleanupEquations() {
  hostRef = null;
  contextRef = null;
}
