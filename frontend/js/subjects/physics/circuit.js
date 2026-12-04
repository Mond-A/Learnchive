import { toolHeader, bindActions, stage, setFeedback, metric } from "../shared/tool-shell.js";

let hostRef = null;
let contextRef = null;
let state = null;
let selectedComponent = null;
let selectedWire = null;
let pendingTerminal = null;
let drag = null;
let solveResult = null;
let feedbackMessage = "";

const TYPES = {
  battery: { label: "电池", color: "var(--md-sys-color-primary)", voltage: 6 },
  switch: { label: "开关", color: "var(--md-sys-color-tertiary)", closed: true },
  bulb: { label: "灯泡", color: "var(--md-sys-color-tertiary)", resistance: 10 },
  resistor: { label: "电阻", color: "var(--md-sys-color-secondary)", resistance: 10 },
  ammeter: { label: "电流表", color: "var(--md-sys-color-primary)" },
  voltmeter: { label: "电压表", color: "var(--md-sys-color-secondary)" },
};

function component(id, type, x1, y1, x2, y2, extra = {}) {
  return { id, type, x1, y1, x2, y2, voltage: TYPES[type]?.voltage || 0, resistance: TYPES[type]?.resistance || 10, closed: type === "switch", ...extra };
}

function wire(id, a, b) {
  return { id, a, b };
}

function initialSeries() {
  return {
    components: [
      component("bat", "battery", 140, 220, 140, 390, { voltage: 6 }),
      component("sw", "switch", 300, 220, 400, 220),
      component("amm", "ammeter", 430, 220, 530, 220),
      component("bulb", "bulb", 620, 220, 620, 350, { resistance: 10 }),
      component("volt", "voltmeter", 760, 210, 760, 360),
    ],
    wires: [
      wire("w1", { comp: "bat", term: "a" }, { comp: "sw", term: "a" }),
      wire("w2", { comp: "sw", term: "b" }, { comp: "amm", term: "a" }),
      wire("w3", { comp: "amm", term: "b" }, { comp: "bulb", term: "a" }),
      wire("w4", { comp: "bulb", term: "b" }, { comp: "bat", term: "b" }),
      wire("w5", { comp: "volt", term: "a" }, { comp: "bulb", term: "a" }),
      wire("w6", { comp: "volt", term: "b" }, { comp: "bulb", term: "b" }),
    ],
  };
}

function initialParallel() {
  return {
    components: [
      component("bat", "battery", 140, 230, 140, 410, { voltage: 6 }),
      component("sw", "switch", 270, 230, 370, 230),
      component("amm", "ammeter", 400, 230, 500, 230),
      component("b1", "bulb", 610, 230, 610, 330, { resistance: 10 }),
      component("b2", "bulb", 760, 230, 760, 330, { resistance: 15 }),
      component("volt", "voltmeter", 880, 220, 880, 350),
    ],
    wires: [
      wire("w1", { comp: "bat", term: "a" }, { comp: "sw", term: "a" }),
      wire("w2", { comp: "sw", term: "b" }, { comp: "amm", term: "a" }),
      wire("w3", { comp: "amm", term: "b" }, { comp: "b1", term: "a" }),
      wire("w4", { comp: "b1", term: "b" }, { comp: "bat", term: "b" }),
      wire("w5", { comp: "amm", term: "b" }, { comp: "b2", term: "a" }),
      wire("w6", { comp: "b2", term: "b" }, { comp: "bat", term: "b" }),
      wire("w7", { comp: "volt", term: "a" }, { comp: "b1", term: "a" }),
      wire("w8", { comp: "volt", term: "b" }, { comp: "b1", term: "b" }),
    ],
  };
}

export function renderCircuit(host, ctx) {
  hostRef = host;
  contextRef = ctx;
  state = initialSeries();
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "电学实验室",
    subtitle: "搭建串联或并联电路，改变电压和电阻，读取电流表/电压表。计算由本地 MNA 求解器完成。",
    actions: `<button class="btn btn-secondary" data-action="series">串联示例</button><button class="btn btn-secondary" data-action="parallel">并联示例</button>`,
  })}
  <div class="subject-circuit-layout">
    <section>
      ${stage({ id: "circuit-stage", body: `<svg id="circuit-svg" class="subject-circuit-svg" viewBox="0 0 1000 520" role="img" aria-label="可交互电路画布"></svg>` })}
      <div class="subject-toolbar">
        ${Object.entries(TYPES).map(([type, meta]) => `<button class="btn btn-secondary" data-action="add-${type}">${meta.label}</button>`).join("")}
        <button class="btn btn-secondary" data-action="toggle-switch">切换开关</button>
        <button class="btn btn-secondary" data-action="record">记录实验</button>
        <button class="btn btn-secondary" data-action="delete">删除选中</button>
        <button class="btn btn-secondary" data-action="clear-wire">取消连线</button>
      </div>
      <div class="subject-feedback" id="circuit-feedback" hidden></div>
    </section>
    <aside class="subject-panel">
      <h2>电路读数</h2>
      <div class="subject-metrics">
        ${metric("状态", "—", "primary")}
        ${metric("总电流", "—")}
        ${metric("总功率", "—")}
        ${metric("电压", "—")}
      </div>
      <div class="subject-circuit-readout" id="circuit-readout"></div>
      <div class="subject-editor" id="component-editor"><h3>元件参数</h3><p class="muted">点击画布中的元件后编辑。</p></div>
      <p class="field-hint">拖动元件移动；点击元件选中；点击两个接线端添加导线；开关可点击切换。红色端点表示正在连线。</p>
    </aside>
  </div>`;
  bindActions(host, {
    series: () => { state = initialSeries(); resetSelection(); renderCircuitDrawing(); },
    parallel: () => { state = initialParallel(); resetSelection(); renderCircuitDrawing(); },
    "toggle-switch": () => toggleSwitch(),
    record: () => recordExperiment(),
    delete: () => deleteSelected(),
    "clear-wire": () => { pendingTerminal = null; renderCircuitDrawing(); },
  });
  Object.keys(TYPES).forEach((type) => {
    host.querySelector(`[data-action="add-${type}"]`)?.addEventListener("click", () => addComponent(type));
  });
  host.querySelector("#circuit-svg").addEventListener("pointerdown", onCanvasPointerDown);
  renderCircuitDrawing();
}

function resetSelection() {
  selectedComponent = null;
  selectedWire = null;
  pendingTerminal = null;
  feedbackMessage = "";
}

function terminalPos(comp, term) {
  return term === "a" ? { x: comp.x1, y: comp.y1 } : { x: comp.x2, y: comp.y2 };
}

function componentById(id) {
  return state.components.find((comp) => comp.id === id);
}

function renderCircuitDrawing() {
  if (!hostRef) return;
  const svg = hostRef.querySelector("#circuit-svg");
  if (!svg) return;
  const wires = state.wires.map((item) => {
    const a = componentById(item.a.comp);
    const b = componentById(item.b.comp);
    if (!a || !b) return "";
    const p1 = terminalPos(a, item.a.term);
    const p2 = terminalPos(b, item.b.term);
    return `<line class="subject-circuit-wire ${selectedWire === item.id ? "is-live" : ""}" data-wire="${item.id}" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}"></line>`;
  }).join("");
  const components = state.components.map((comp) => renderComponent(comp)).join("");
  const pending = pendingTerminal
    ? `<circle cx="${pendingTerminal.x}" cy="${pendingTerminal.y}" r="6" fill="var(--md-sys-color-error)" opacity="0.85"></circle>`
    : "";
  svg.innerHTML = `
    <defs><pattern id="circuit-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M 24 0 L 0 0 0 24" fill="none" stroke="var(--md-sys-color-surface-container)" stroke-width="1"></path></pattern></defs>
    <rect width="1000" height="520" fill="url(#circuit-grid)"></rect>
    ${wires}
    ${components}
    ${pending}
  `;
  const result = solveCircuit();
  solveResult = result;
  renderReadout(result);
  updateMetrics(result);
  renderComponentEditor();
  bindSvgEvents(svg);
}

function renderComponent(comp) {
  const p1 = terminalPos(comp, "a");
  const p2 = terminalPos(comp, "b");
  const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180 / Math.PI;
  const selected = selectedComponent === comp.id;
  const color = selected ? "var(--md-sys-color-primary)" : "var(--md-sys-color-on-surface)";
  let body = "";
  if (comp.type === "battery") {
    body = `<g transform="rotate(${angle} ${mid.x} ${mid.y})">
      <line x1="${mid.x - 18}" y1="${mid.y - 18}" x2="${mid.x - 18}" y2="${mid.y + 18}" stroke="${color}" stroke-width="3"></line>
      <line x1="${mid.x + 18}" y1="${mid.y - 10}" x2="${mid.x + 18}" y2="${mid.y + 10}" stroke="${color}" stroke-width="3"></line>
      <text x="${mid.x}" y="${mid.y - 28}" text-anchor="middle" fill="${color}" font-size="13">${comp.voltage} V</text>
    </g>`;
  } else if (comp.type === "resistor") {
    body = `<rect x="${mid.x - 48}" y="${mid.y - 14}" width="96" height="28" rx="8" fill="var(--md-sys-color-surface-container-high)" stroke="${color}" stroke-width="2"></rect>
      <text x="${mid.x}" y="${mid.y - 22}" text-anchor="middle" fill="${color}" font-size="12">${comp.resistance} Ω</text>`;
  } else if (comp.type === "bulb") {
    body = `<circle cx="${mid.x}" cy="${mid.y}" r="26" fill="var(--md-sys-color-tertiary-container)" stroke="${color}" stroke-width="2"></circle>
      <path d="M ${mid.x - 14} ${mid.y - 14} L ${mid.x + 14} ${mid.y + 14} M ${mid.x + 14} ${mid.y - 14} L ${mid.x - 14} ${mid.y + 14}" stroke="${color}" stroke-width="2"></path>
      <text x="${mid.x}" y="${mid.y + 44}" text-anchor="middle" fill="${color}" font-size="12">${comp.resistance} Ω</text>`;
  } else if (comp.type === "switch") {
    body = `<circle cx="${mid.x - 36}" cy="${mid.y}" r="5" fill="${color}"></circle>
      <circle cx="${mid.x + 36}" cy="${mid.y}" r="5" fill="${color}"></circle>
      <line x1="${mid.x - 30}" y1="${mid.y}" x2="${mid.x + 30}" y2="${mid.y}" stroke="${color}" stroke-width="3" transform="rotate(${comp.closed ? 0 : -24} ${mid.x} ${mid.y})"></line>
      <text x="${mid.x}" y="${mid.y - 20}" text-anchor="middle" fill="${color}" font-size="12">${comp.closed ? "闭合" : "断开"}</text>`;
  } else {
    body = `<circle cx="${mid.x}" cy="${mid.y}" r="24" fill="var(--md-sys-color-surface)" stroke="${color}" stroke-width="2"></circle>
      <text x="${mid.x}" y="${mid.y + 6}" text-anchor="middle" fill="${color}" font-size="17">${comp.type === "ammeter" ? "A" : "V"}</text>
      <text x="${mid.x}" y="${mid.y + 40}" text-anchor="middle" fill="${color}" font-size="11">${comp.type === "ammeter" ? "电流表" : "电压表"}</text>`;
  }
  return `<g class="subject-circuit-component" data-component="${comp.id}" data-x="${comp.x1}" data-y="${comp.y1}">
    <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${color}" stroke-width="2" opacity="0.25"></line>
    ${body}
    <circle class="subject-circuit-terminal" data-terminal="${comp.id}:a" cx="${p1.x}" cy="${p1.y}" r="7"></circle>
    <circle class="subject-circuit-terminal" data-terminal="${comp.id}:b" cx="${p2.x}" cy="${p2.y}" r="7"></circle>
  </g>`;
}

function bindSvgEvents(svg) {
  svg.querySelectorAll("[data-terminal]").forEach((terminal) => {
    terminal.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
      const [comp, term] = terminal.dataset.terminal.split(":");
      handleTerminalClick(comp, term);
    });
  });
  svg.querySelectorAll("[data-component]").forEach((group) => {
    group.addEventListener("pointerdown", (event) => {
      if (event.target.closest("[data-terminal]")) return;
      event.stopPropagation();
      selectedComponent = group.dataset.component;
      selectedWire = null;
      const comp = componentById(selectedComponent);
      if (!comp) return;
      drag = { id: comp.id, sx: event.clientX, sy: event.clientY, x1: comp.x1, y1: comp.y1, x2: comp.x2, y2: comp.y2 };
      document.addEventListener("pointermove", onDragMove);
      document.addEventListener("pointerup", onDragEnd, { once: true });
      renderCircuitDrawing();
    });
    group.addEventListener("click", (event) => {
      if (event.target.closest("[data-terminal]")) return;
      const comp = componentById(group.dataset.component);
      if (comp?.type === "switch" && !drag) {
        comp.closed = !comp.closed;
        renderCircuitDrawing();
      }
    });
  });
  svg.querySelectorAll("[data-wire]").forEach((line) => {
    line.addEventListener("click", () => {
      selectedWire = line.dataset.wire;
      selectedComponent = null;
      renderCircuitDrawing();
    });
  });
}

function handleTerminalClick(compId, term) {
  const comp = componentById(compId);
  if (!comp) return;
  if (!pendingTerminal) {
    pendingTerminal = { comp: compId, term, ...terminalPos(comp, term) };
    selectedComponent = compId;
    renderCircuitDrawing();
    return;
  }
  if (pendingTerminal.comp === compId && pendingTerminal.term === term) {
    pendingTerminal = null;
    renderCircuitDrawing();
    return;
  }
  const duplicate = state.wires.find((item) =>
    item.a.comp === pendingTerminal.comp && item.a.term === pendingTerminal.term &&
    item.b.comp === compId && item.b.term === term ||
    item.b.comp === pendingTerminal.comp && item.b.term === pendingTerminal.term &&
    item.a.comp === compId && item.a.term === term
  );
  if (!duplicate) {
    state.wires.push(wire(`w${Date.now()}`, { comp: pendingTerminal.comp, term: pendingTerminal.term }, { comp: compId, term }));
  }
  pendingTerminal = null;
  renderCircuitDrawing();
}

function onDragMove(event) {
  if (!drag) return;
  const comp = componentById(drag.id);
  if (!comp) return;
  const dx = event.clientX - drag.sx;
  const dy = event.clientY - drag.sy;
  comp.x1 = Math.round((drag.x1 + dx) / 10) * 10;
  comp.y1 = Math.round((drag.y1 + dy) / 10) * 10;
  comp.x2 = Math.round((drag.x2 + dx) / 10) * 10;
  comp.y2 = Math.round((drag.y2 + dy) / 10) * 10;
  renderCircuitDrawing();
}

function onDragEnd() {
  document.removeEventListener("pointermove", onDragMove);
  drag = null;
}

function onCanvasPointerDown(event) {
  if (event.target === event.currentTarget) {
    selectedComponent = null;
    selectedWire = null;
    pendingTerminal = null;
    renderCircuitDrawing();
  }
}

function addComponent(type) {
  const id = `${type}-${Date.now()}`;
  const horizontal = type !== "battery" && type !== "voltmeter";
  const base = { x1: 220 + (state.components.length % 3) * 120, y1: 120 + (state.components.length % 2) * 40 };
  const comp = component(id, type, base.x1, base.y1, base.x1 + (horizontal ? 90 : 0), base.y1 + (horizontal ? 0 : 90));
  state.components.push(comp);
  selectedComponent = id;
  pendingTerminal = null;
  feedbackMessage = "元件已添加，请点击两个接线端连接导线。";
  renderCircuitDrawing();
}

function toggleSwitch() {
  const comp = selectedComponent ? componentById(selectedComponent) : state.components.find((item) => item.type === "switch");
  if (!comp) {
    setFeedback(hostRef, "#circuit-feedback", "请先选中一个开关。", "warning");
    return;
  }
  if (comp.type !== "switch") {
    setFeedback(hostRef, "#circuit-feedback", "选中的不是开关。", "warning");
    return;
  }
  comp.closed = !comp.closed;
  renderCircuitDrawing();
}

function recordExperiment() {
  if (!solveResult?.ok) {
    setFeedback(hostRef, "#circuit-feedback", solveResult?.message || "电路尚未求解。", "warning");
    return;
  }
  contextRef.recordAttempt({
    subject: "physics",
    tool: "circuit",
    correct: 1,
    total: 1,
    detail: {
      totalCurrent: Number((solveResult.totalCurrent * 1000).toFixed(1)),
      totalPower: Number(solveResult.totalPower.toFixed(2)),
      open: solveResult.anyOpen,
    },
  });
  setFeedback(hostRef, "#circuit-feedback", "实验读数已记录到学科练习。", "success");
}

function deleteSelected() {
  if (selectedWire) {
    state.wires = state.wires.filter((item) => item.id !== selectedWire);
    selectedWire = null;
  } else if (selectedComponent) {
    state.components = state.components.filter((item) => item.id !== selectedComponent);
    state.wires = state.wires.filter((item) => item.a.comp !== selectedComponent && item.b.comp !== selectedComponent);
    selectedComponent = null;
  } else {
    setFeedback(hostRef, "#circuit-feedback", "先点击一个元件或导线。", "warning");
    return;
  }
  renderCircuitDrawing();
}

// ── MNA solver ────────────────────────────────────────────────────────────
class UnionFind {
  constructor() { this.parent = new Map(); }
  find(x) {
    if (!this.parent.has(x)) this.parent.set(x, x);
    const p = this.parent.get(x);
    if (p !== x) this.parent.set(x, this.find(p));
    return this.parent.get(x);
  }
  union(a, b) {
    const ra = this.find(a); const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

function solveCircuit() {
  if (!state) return { ok: false, message: "没有电路" };
  const uf = new UnionFind();
  state.components.forEach((comp) => {
    uf.find(`${comp.id}:a`); uf.find(`${comp.id}:b`);
  });
  state.wires.forEach((item) => uf.union(`${item.a.comp}:${item.a.term}`, `${item.b.comp}:${item.b.term}`));
  const nodes = new Map();
  state.components.forEach((comp) => {
    [uf.find(`${comp.id}:a`), uf.find(`${comp.id}:b`)].forEach((root) => {
      if (!nodes.has(root)) nodes.set(root, nodes.size);
    });
  });
  const nodeCount = nodes.size;
  if (!nodeCount) return { ok: false, message: "请先放置元件" };
  const batteries = state.components.filter((comp) => comp.type === "battery" && Number(comp.voltage) !== 0);
  if (!batteries.length) return { ok: false, message: "电路需要至少一个电池" };
  const ground = uf.find(`${batteries[0].id}:b`);
  const groundIndex = nodes.get(ground);
  const nodeIndex = new Map([...nodes.entries()].filter(([, index]) => index !== groundIndex).map(([root, index]) => [root, index > groundIndex ? index - 1 : index]));
  const n = nodeCount - 1;
  const sources = [];
  const size = n + batteries.length;
  const A = Array.from({ length: size }, () => Array(size).fill(0));
  const z = Array(size).fill(0);

  function stampResistor(rootA, rootB, resistance) {
    if (!Number.isFinite(resistance) || resistance <= 0) return;
    const a = nodeIndex.get(rootA); const b = nodeIndex.get(rootB);
    const g = 1 / resistance;
    if (a !== undefined) A[a][a] += g;
    if (b !== undefined) A[b][b] += g;
    if (a !== undefined && b !== undefined) { A[a][b] -= g; A[b][a] -= g; }
  }

  state.components.forEach((comp) => {
    const rootA = uf.find(`${comp.id}:a`);
    const rootB = uf.find(`${comp.id}:b`);
    if (comp.type === "switch") {
      stampResistor(rootA, rootB, comp.closed ? 1e-3 : 1e12);
    } else if (comp.type === "ammeter") {
      stampResistor(rootA, rootB, 1e-3);
    } else if (comp.type === "voltmeter") {
      stampResistor(rootA, rootB, 1e9);
    } else if (comp.type === "bulb" || comp.type === "resistor") {
      stampResistor(rootA, rootB, Math.max(0.1, Number(comp.resistance) || 10));
    } else if (comp.type === "battery") {
      const index = sources.length;
      comp._sourceIndex = index;
      const a = nodeIndex.get(rootA); const b = nodeIndex.get(rootB);
      if (a !== undefined) { A[a][n + index] += 1; A[n + index][a] += 1; }
      if (b !== undefined) { A[b][n + index] -= 1; A[n + index][b] -= 1; }
      z[n + index] = Number(comp.voltage) || 0;
      sources.push(comp);
    }
  });
  // Small leakage keeps floating subnetworks solvable.
  for (let i = 0; i < n; i++) A[i][i] += 1e-9;

  const x = gaussian(A, z);
  if (!x) return { ok: false, message: "电路无法求解，请检查连接是否形成闭合回路" };
  const voltageOf = (root) => root === ground ? 0 : (x[nodeIndex.get(root)] || 0);
  const values = new Map();
  let totalPower = 0;
  let totalCurrent = 0;
  let anyOpen = false;
  state.components.forEach((comp) => {
    const rootA = uf.find(`${comp.id}:a`); const rootB = uf.find(`${comp.id}:b`);
    const vA = voltageOf(rootA); const vB = voltageOf(rootB); const v = vA - vB;
    let current = 0;
    if (comp.type === "battery") current = x[n + comp._sourceIndex] || 0;
    else if (comp.type === "switch") { current = v / (comp.closed ? 1e-3 : 1e12); if (!comp.closed) anyOpen = true; }
    else if (comp.type === "ammeter") current = v / 1e-3;
    else if (comp.type === "voltmeter") current = v / 1e9;
    else current = v / Math.max(0.1, Number(comp.resistance) || 10);
    values.set(comp.id, { voltage: v, current });
    if (comp.type !== "battery") {
      totalPower += Math.abs(v * current);
      if (comp.type === "ammeter") totalCurrent = Math.abs(current);
    }
  });
  const sourcePower = batteries.reduce((sum, comp) => sum + Math.abs((comp.voltage || 0) * (x[n + comp._sourceIndex] || 0)), 0);
  const warnings = [];
  state.components.forEach((comp) => {
    const val = values.get(comp.id);
    if (!val) return;
    if (comp.type === "ammeter" && Math.abs(val.voltage) > 1 && Math.abs(val.current) > 5) {
      warnings.push("电流表可能并联在电源或元件两端；电流表应串联。");
    }
    if (comp.type === "voltmeter" && Math.abs(val.current) < 1e-6 && Math.abs(val.voltage) > 0.5) {
      const rootA = uf.find(`${comp.id}:a`);
      const rootB = uf.find(`${comp.id}:b`);
      const hasParallelBranch = state.components.some((other) => {
        if (other.id === comp.id || other.type === "voltmeter") return false;
        const otherA = uf.find(`${other.id}:a`);
        const otherB = uf.find(`${other.id}:b`);
        return (otherA === rootA && otherB === rootB) || (otherA === rootB && otherB === rootA);
      });
      if (!hasParallelBranch) warnings.push("电压表可能串联在电路中；电压表应并联。");
    }
  });
  return {
    ok: true, values, totalPower: Math.max(totalPower, sourcePower), totalCurrent,
    anyOpen, warnings, message: anyOpen ? "开关断开，电路中没有持续电流" : "电路已闭合",
  };
}

function gaussian(matrix, vector) {
  const n = vector.length;
  const a = matrix.map((row, index) => [...row, vector[index]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-12) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const divisor = a[col][col];
    for (let j = col; j <= n; j++) a[col][j] /= divisor;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = col; j <= n; j++) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map((row) => row[n]);
}

function updateMetrics(result) {
  const metrics = hostRef.querySelectorAll(".subject-metric strong");
  if (metrics.length >= 4) {
    metrics[0].textContent = result.ok ? (result.anyOpen ? "断开" : "闭合") : "异常";
    metrics[1].textContent = result.ok ? `${(result.totalCurrent * 1000).toFixed(1)} mA` : "—";
    metrics[2].textContent = result.ok ? `${result.totalPower.toFixed(2)} W` : "—";
    const battery = state.components.find((comp) => comp.type === "battery");
    metrics[3].textContent = result.ok && battery ? `${battery.voltage} V` : "—";
  }
}

function renderReadout(result) {
  if (!hostRef) return;
  const node = hostRef.querySelector("#circuit-readout");
  if (!node) return;
  if (!result.ok) {
    node.innerHTML = `<p class="subject-feedback is-warning">${result.message}</p>`;
    return;
  }
  const rows = state.components.map((comp) => {
    const val = result.values.get(comp.id) || { voltage: 0, current: 0 };
    let reading = "";
    if (comp.type === "ammeter") reading = `I = ${(Math.abs(val.current) * 1000).toFixed(1)} mA`;
    else if (comp.type === "voltmeter") reading = `U = ${Math.abs(val.voltage).toFixed(2)} V`;
    else if (comp.type === "battery") reading = `${comp.voltage} V`;
    else reading = `U = ${Math.abs(val.voltage).toFixed(2)} V · I = ${(Math.abs(val.current) * 1000).toFixed(1)} mA`;
    const direction = Math.abs(val.current) > 1e-9 ? ` · 电流 ${val.current >= 0 ? "a→b" : "b→a"}` : "";
    return `<div><span>${TYPES[comp.type]?.label || comp.type}${comp.type === "switch" ? `（${comp.closed ? "闭合" : "断开"}）` : ""}</span><strong>${reading}${direction}</strong></div>`;
  }).join("");
  node.innerHTML = `${rows}${(result.warnings || []).map((warning) => `<p class="subject-feedback is-warning">${warning}</p>`).join("")}`;
  if (feedbackMessage) setFeedback(hostRef, "#circuit-feedback", feedbackMessage, "info");
}

function renderComponentEditor() {
  if (!hostRef) return;
  const node = hostRef.querySelector("#component-editor");
  if (!node) return;
  const comp = selectedComponent ? componentById(selectedComponent) : null;
  if (!comp) {
    node.innerHTML = `<h3>元件参数</h3><p class="muted">点击画布中的元件后编辑。</p>`;
    return;
  }
  const typeLabel = TYPES[comp.type]?.label || comp.type;
  if (comp.type === "battery") {
    node.innerHTML = `<h3>${typeLabel} · 电压</h3><label class="subject-field"><span>电压（V）</span><input class="input" id="circuit-value" type="number" min="0" max="36" step="0.5" value="${comp.voltage}"></label><p class="field-hint">改变电压后，电流和功率会实时变化。</p>`;
  } else if (comp.type === "bulb" || comp.type === "resistor") {
    node.innerHTML = `<h3>${typeLabel} · 电阻</h3><label class="subject-field"><span>电阻（Ω）</span><input class="input" id="circuit-value" type="number" min="0.1" max="1000" step="1" value="${comp.resistance}"></label><p class="field-hint">灯泡按定值电阻近似，观察 U、I、P 的变化。</p>`;
  } else if (comp.type === "switch") {
    node.innerHTML = `<h3>${typeLabel}</h3><button class="btn btn-secondary" data-action="toggle-switch">当前：${comp.closed ? "闭合" : "断开"} · 点击切换</button>`;
  } else {
    node.innerHTML = `<h3>${typeLabel}</h3><p>理想${comp.type === "ammeter" ? "电流表串联，内阻近似为 0" : "电压表并联，内阻近似无穷大"}。</p>`;
  }
  node.querySelector("#circuit-value")?.addEventListener("change", (event) => {
    const value = Number(event.target.value);
    if (!Number.isFinite(value)) return;
    if (comp.type === "battery") comp.voltage = Math.max(0, Math.min(36, value));
    else comp.resistance = Math.max(0.1, Math.min(1000, value));
    renderCircuitDrawing();
    setFeedback(hostRef, "#circuit-feedback", "元件参数已更新。", "success");
  });
  node.querySelector("[data-action='toggle-switch']")?.addEventListener("click", () => toggleSwitch());
}

export function cleanupCircuit() {
  document.removeEventListener("pointermove", onDragMove);
  hostRef = null;
  contextRef = null;
  state = null;
  pendingTerminal = null;
  selectedComponent = null;
  selectedWire = null;
  drag = null;
}
