import { loadJSON } from "../shared/data-loader.js";
import { toolHeader, bindActions, stage, feedback, setFeedback } from "../shared/tool-shell.js";
import { escapeHTML } from "../../ui.js";

const MAPS = {
  china: {
    path: "/data/subjects/geography/china-provinces.geojson",
    viewBox: [0, 0, 920, 620],
    bounds: [73, 18, 135, 54],
    label: "中国省级行政区",
    markerIds: ["CN-HK", "CN-MO", "CN-TW"],
    note: "Natural Earth / GeoBoundaries 公共领域数据，34 个省级行政区（含港澳台）；正式发布前需按地图管理要求复核边界。",
  },
  world: {
    path: "/data/subjects/geography/world.geojson",
    viewBox: [0, 0, 1000, 520],
    bounds: [-180, -60, 180, 85],
    label: "世界国家和地区",
    markerIds: [],
    note: "Natural Earth 公共领域数据，177 个国家/地区；小岛屿与争议地区不代表本项目政治立场。",
  },
};

function project([lon, lat], bounds, box) {
  const [minLon, minLat, maxLon, maxLat] = bounds;
  const [x, y, width, height] = box;
  return [x + ((lon - minLon) / (maxLon - minLon)) * width, y + ((maxLat - lat) / (maxLat - minLat)) * height];
}

function ringPath(ring, bounds, box) {
  if (!Array.isArray(ring) || !ring.length) return "";
  return ring.map((point, index) => {
    const [x, y] = project(point, bounds, box);
    return `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ") + " Z";
}

function geometryPath(geometry, bounds, box) {
  if (!geometry) return "";
  if (geometry.type === "Polygon") return geometry.coordinates.map((ring) => ringPath(ring, bounds, box)).join(" ");
  if (geometry.type === "MultiPolygon") return geometry.coordinates.flatMap((poly) => poly.map((ring) => ringPath(ring, bounds, box))).join(" ");
  return "";
}

function mapSvg(features, config, className = "") {
  const paths = features.map((feature) => `<path class="map-region" data-id="${escapeHTML(feature.properties.id)}" data-name="${escapeHTML(feature.properties.name)}" d="${geometryPath(feature.geometry, config.bounds, config.viewBox)}" tabindex="0" role="button" aria-label="${escapeHTML(feature.properties.name)}"></path>`).join("");
  const markers = (config.markerIds || []).map((id) => {
    const feature = features.find((item) => item.properties.id === id);
    if (!feature) return "";
    const [x, y] = project([feature.properties.center_lon, feature.properties.center_lat], config.bounds, config.viewBox);
    return `<circle class="map-region-marker" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" data-id="${escapeHTML(id)}" data-name="${escapeHTML(feature.properties.name)}" tabindex="0" role="button" aria-label="${escapeHTML(feature.properties.name)}"><title>${escapeHTML(feature.properties.name)}</title></circle>`;
  }).join("");
  return `<svg class="${className}" viewBox="${config.viewBox.join(" ")}" role="img" aria-label="${escapeHTML(config.label)}">
    <rect width="100%" height="100%" fill="var(--md-sys-color-surface)"></rect>
    ${paths}
    ${markers}
  </svg>`;
}

export async function renderChina(host, ctx) {
  return renderMapQuiz(host, ctx, "china", "中国地理识图", "点击省级行政区（含港澳台）。题目会在省名、省会和区域之间切换。");
}

export async function renderWorld(host, ctx) {
  return renderMapQuiz(host, ctx, "world", "世界地理识图", "点击国家。题目会在国家名、首都和所属大洲之间切换。");
}

async function renderMapQuiz(host, ctx, kind, title, subtitle) {
  const config = MAPS[kind];
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool, title, subtitle,
    actions: `<button class="btn btn-secondary" data-action="next">下一题</button>`,
  })}
  <div class="subject-grid">
    <section class="subject-panel">
      <div class="subject-toolbar">
        <button class="btn btn-secondary" data-action="mode-name">识别名称</button>
        <button class="btn btn-secondary" data-action="mode-capital">识别${kind === "china" ? "省会" : "首都"}</button>
        <button class="btn btn-secondary" data-action="mode-region">识别${kind === "china" ? "区域" : "大洲"}</button>
        <button class="btn btn-secondary" data-action="mode-feature">山脉/地形区</button><button class="btn btn-secondary" data-action="mode-river">河流</button>
      </div>
      <div class="subject-quiz-meta"><span id="map-prompt">正在加载地图…</span><span id="map-score">0 / 0</span></div>
      <div class="subject-map-wrap">${stage({ id: "map-stage", className: "is-canvas", label: config.label, body: `<div id="map-svg-host"></div><div class="subject-map-tooltip" id="map-tooltip" hidden></div>` })}</div>
      <div class="subject-feedback" id="map-feedback" hidden></div>
      <p class="field-hint">${escapeHTML(config.note)}</p>
    </section>
    <aside class="subject-panel">
      <h2>怎么做</h2>
      <ol><li>读题，确认要找的是名称、${kind === "china" ? "省会" : "首都"}还是${kind === "china" ? "区域" : "大洲"}。</li><li>点击地图上对应的区域。</li><li>答错会显示正确位置，并可以记录到错题本。</li></ol>
      <div id="map-answer" class="subject-math-readout">加载后开始。</div>
    </aside>
  </div>`;
  const data = await loadJSON(config.path);
  const features = data.features.filter((feature) => feature.properties.name);
  const physical = await loadJSON(kind === "china" ? "/data/subjects/geography/china-features.json" : "/data/subjects/geography/world-features.json");
  const mapHost = host.querySelector("#map-svg-host");
  mapHost.innerHTML = mapSvg(features, config, "subject-map-svg");
  const svg = mapHost.querySelector("svg");
  if (physical) {
    const riverPaths = physical.rivers.map((river) => {
      const d = river.points.map((point, index) => {
        const [x, y] = project(point, config.bounds, config.viewBox);
        return `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(" ");
      return `<path class="map-river" data-feature="river:${river.id}" data-name="${escapeHTML(river.name)}" d="${d}" tabindex="0" role="button" aria-label="${escapeHTML(river.name)}"><title>${escapeHTML(river.name)}</title></path>`;
    }).join("");
    const markers = [...physical.mountains, ...physical.terrain].map((item) => {
      const [x, y] = project([item.lon, item.lat], config.bounds, config.viewBox);
      return `<g data-feature="feature:${item.id}" data-name="${escapeHTML(item.name)}" tabindex="0" role="button" aria-label="${escapeHTML(item.name)}">
        <circle class="map-marker" cx="${x}" cy="${y}" r="7"></circle><title>${escapeHTML(item.name)}</title>
      </g>`;
    }).join("");
    svg.insertAdjacentHTML("beforeend", `<g class="map-physical">${riverPaths}${markers}</g>`);
  }
  const prompt = host.querySelector("#map-prompt");
  const score = host.querySelector("#map-score");
  const answerNode = host.querySelector("#map-answer");
  const tooltip = host.querySelector("#map-tooltip");
  let mode = "name";
  let target = null;
  let featureTarget = null;
  let answered = false;
  let correct = 0;
  let total = 0;

  function physicalItems() {
    if (!physical) return [];
    return [
      ...physical.mountains.map((item) => ({ ...item, kind: "mountain" })),
      ...physical.terrain.map((item) => ({ ...item, kind: "terrain" })),
    ];
  }

  function newQuestion() {
    answered = false;
    svg.querySelectorAll(".map-region, .map-region-marker").forEach((node) => node.classList.remove("is-correct", "is-wrong", "is-target"));
    svg.querySelectorAll(".map-marker, .map-river").forEach((node) => node.classList.remove("is-correct", "is-target"));
    target = features[Math.floor(Math.random() * features.length)];
    featureTarget = null;
    const name = target.properties.name;
    if (mode === "name") prompt.textContent = `点击：${name}`;
    else if (mode === "capital") prompt.textContent = `点击省会/首都是「${target.properties.capital || "未知"}」的${kind === "china" ? "省级行政区" : "国家"}`;
    else if (mode === "feature") {
      featureTarget = physicalItems()[Math.floor(Math.random() * physicalItems().length)];
      prompt.textContent = `点击：${featureTarget.name}（${featureTarget.kind === "terrain" ? "地形区" : "山脉"}）`;
    } else if (mode === "river") {
      featureTarget = physical.rivers[Math.floor(Math.random() * physical.rivers.length)];
      prompt.textContent = `点击：${featureTarget.name}`;
    } else prompt.textContent = `点击属于「${kind === "china" ? target.properties.region : target.properties.continent}」的${kind === "china" ? "省级行政区" : "国家"}`;
    score.textContent = `${correct} / ${total}`;
    answerNode.textContent = mode === "feature" || mode === "river" ? "选择地图上的标记或河流。" : "选择一个区域。";
    host.querySelector("#map-feedback").hidden = true;
  }

  function findFeature(id) {
    return features.find((feature) => feature.properties.id === id);
  }

  function choose(node) {
    if (answered || mode === "feature" || mode === "river") return;
    const feature = findFeature(node.dataset.id);
    if (!feature) return;
    answered = true;
    const expected = target.properties;
    const got = feature.properties;
    const right = mode === "name"
      ? got.id === expected.id
      : mode === "capital"
        ? got.capital && expected.capital && got.capital === expected.capital
        : (kind === "china" ? got.region === expected.region : got.continent === expected.continent);
    total += 1;
    if (right) {
      correct += 1;
      node.classList.add("is-correct");
      answerNode.textContent = `正确：${got.name}${mode === "capital" ? `，${kind === "china" ? "省会" : "首都"} ${got.capital || "未知"}` : ""}。`;
      setFeedback(host, "#map-feedback", "答对了。继续下一题。", "success");
      ctx.recordAttempt({ subject: "geography", tool: kind, correct: 1, total: 1, detail: { mode, target: expected.name } });
    } else {
      node.classList.add("is-wrong");
      svg.querySelectorAll(`[data-id="${CSS.escape(expected.id)}"]`).forEach((item) => item.classList.add("is-correct"));
      answerNode.textContent = `正确答案：${expected.name}${mode === "capital" ? `，${kind === "china" ? "省会" : "首都"} ${expected.capital || "未知"}` : ""}。`;
      setFeedback(host, "#map-feedback", "再看一眼正确位置，记录错题后可再试。", "warning");
      ctx.addError({
        subject: "地理",
        question: prompt.textContent,
        studentAnswer: got.name,
        correctAnswer: expected.name,
        analysis: `地图识图题：${prompt.textContent}；正确区域是 ${expected.name}。`,
        knowledgePoints: [kind === "china" ? "中国地理" : "世界地理", mode],
        source: `subject-tool:${kind}`,
      });
      ctx.recordAttempt({ subject: "geography", tool: kind, correct: 0, total: 1, detail: { mode, target: expected.name, chosen: got.name } });
    }
    score.textContent = `${correct} / ${total}`;
  }

  function choosePhysical(node) {
    if (answered || !featureTarget) return;
    const id = node.dataset.feature?.split(":")[1];
    const targetId = featureTarget.id;
    answered = true;
    total += 1;
    const right = id === targetId;
    node.classList.add(right ? "is-correct" : "is-wrong");
    if (right) {
      correct += 1;
      answerNode.textContent = `正确：${featureTarget.name}。`;
      setFeedback(host, "#map-feedback", "答对了。继续下一题。", "success");
      ctx.recordAttempt({ subject: "geography", tool: kind, correct: 1, total: 1, detail: { mode, target: targetId } });
    } else {
      const correctNode = svg.querySelector(`[data-feature$=":${CSS.escape(targetId)}"]`);
      correctNode?.classList.add("is-correct", "is-target");
      answerNode.textContent = `正确答案：${featureTarget.name}。`;
      setFeedback(host, "#map-feedback", "再看一眼正确位置，记录错题后可再试。", "warning");
      ctx.addError({
        subject: "地理", question: prompt.textContent, studentAnswer: node.dataset.name || id,
        correctAnswer: featureTarget.name, analysis: `地图识图题：${prompt.textContent}；正确位置是 ${featureTarget.name}。`,
        knowledgePoints: ["中国地理", mode], source: `subject-tool:${kind}`,
      });
      ctx.recordAttempt({ subject: "geography", tool: kind, correct: 0, total: 1, detail: { mode, target: targetId } });
    }
    score.textContent = `${correct} / ${total}`;
  }

  svg.addEventListener("click", (event) => {
    const physicalNode = event.target.closest("[data-feature]");
    if (physicalNode) { choosePhysical(physicalNode); return; }
    const node = event.target.closest(".map-region, .map-region-marker");
    if (node) choose(node);
  });
  svg.addEventListener("pointermove", (event) => {
    const node = event.target.closest(".map-region, .map-region-marker") || event.target.closest("[data-feature]");
    if (!node) { tooltip.hidden = true; return; }
    const rect = svg.getBoundingClientRect();
    tooltip.hidden = false;
    tooltip.textContent = node.dataset.name || findFeature(node.dataset.id)?.properties.name || "";
    tooltip.style.left = `${event.clientX - rect.left}px`;
    tooltip.style.top = `${event.clientY - rect.top}px`;
  });
  svg.addEventListener("pointerleave", () => { tooltip.hidden = true; });
  bindActions(host, {
    next: () => newQuestion(),
    "mode-name": () => { mode = "name"; newQuestion(); },
    "mode-capital": () => { mode = "capital"; newQuestion(); },
    "mode-region": () => { mode = "region"; newQuestion(); },
    "mode-feature": () => { mode = "feature"; newQuestion(); },
    "mode-river": () => { mode = "river"; newQuestion(); },
  });
  newQuestion();
}

export async function renderLabeling(host, ctx) {
  const config = MAPS.china;
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "地图填图",
    subtitle: "把标签拖到正确的省级行政区；也可以先点标签，再点地图。",
    actions: `<button class="btn btn-secondary" data-action="next">换一组</button>`,
  })}
  <section class="subject-panel">
    <div id="label-prompt" class="subject-quiz-meta"><span>正在加载…</span><span id="label-score">0 / 0</span></div>
    <div class="subject-label-pool" id="label-pool"></div>
    <div class="subject-map-wrap">${stage({ id: "label-stage", className: "is-canvas", label: "中国地图填图", body: `<div id="label-map"></div>` })}</div>
    <div class="subject-feedback" id="label-feedback" hidden></div>
    <p class="field-hint">${escapeHTML(config.note)}</p>
  </section>`;
  const data = await loadJSON(config.path);
  const features = data.features;
  const mapHost = host.querySelector("#label-map");
  mapHost.innerHTML = mapSvg(features, config, "subject-map-svg");
  const svg = mapHost.querySelector("svg");
  const pool = host.querySelector("#label-pool");
  const score = host.querySelector("#label-score");
  const feedbackNode = host.querySelector("#label-feedback");
  let selected = null;
  let labels = [];
  let placed = 0;
  let total = 0;
  let attempts = 0;

  function newRound() {
    selected = null;
    placed = 0;
    total = 0;
    attempts = 0;
    labels = [...features].sort(() => Math.random() - 0.5).slice(0, 5);
    svg.querySelectorAll(".map-region, .map-region-marker").forEach((node) => node.classList.remove("is-correct", "is-wrong"));
    pool.innerHTML = labels.map((feature) => `<button type="button" class="subject-drag-label" draggable="true" data-id="${escapeHTML(feature.properties.id)}">${escapeHTML(feature.properties.name)}</button>`).join("");
    updateScore();
    feedbackNode.hidden = true;
    pool.querySelectorAll(".subject-drag-label").forEach((node) => {
      node.addEventListener("click", () => {
        selected = node.dataset.id;
        pool.querySelectorAll(".subject-drag-label").forEach((item) => item.classList.toggle("is-active", item === node));
      });
      node.addEventListener("dragstart", (event) => {
        selected = node.dataset.id;
        event.dataTransfer.setData("text/plain", node.dataset.id);
      });
    });
  }

  function updateScore() {
    score.textContent = `${placed} / ${labels.length}`;
  }

  function attempt(id) {
    if (!selected) {
      setFeedback(host, "#label-feedback", "先选择一个标签。", "warning");
      return;
    }
    total += 1;
    const feature = features.find((item) => item.properties.id === selected);
    if (id === selected) {
      placed += 1;
      svg.querySelectorAll(`[data-id="${CSS.escape(id)}"]`).forEach((node) => node.classList.add("is-correct"));
      pool.querySelector(`[data-id="${CSS.escape(id)}"]`)?.classList.add("is-placed");
      setFeedback(host, "#label-feedback", `正确：${feature.properties.name}。`, "success");
      selected = null;
    } else {
      svg.querySelectorAll(`[data-id="${CSS.escape(id)}"]`).forEach((node) => node.classList.add("is-wrong"));
      setFeedback(host, "#label-feedback", `这里是${feature?.properties?.name || id}，再找找。`, "warning");
      ctx.addError({
        subject: "地理",
        question: `把「${feature?.properties?.name}」放到正确位置`,
        studentAnswer: id,
        correctAnswer: selected,
        analysis: "地图填图题；需要把行政区名称和位置对应起来。",
        knowledgePoints: ["中国地理", "地图填图"],
        source: "subject-tool:labeling",
      });
    }
    updateScore();
    if (placed === labels.length) {
      ctx.recordAttempt({ subject: "geography", tool: "labeling", correct: placed, total: Math.max(labels.length, total), detail: {} });
      setFeedback(host, "#label-feedback", "这一组全部完成。点击“换一组”继续。", "success");
    }
  }

  svg.addEventListener("click", (event) => {
    const node = event.target.closest(".map-region, .map-region-marker");
    if (node) attempt(node.dataset.id);
  });
  svg.addEventListener("dragover", (event) => event.preventDefault());
  svg.addEventListener("drop", (event) => {
    event.preventDefault();
    const node = event.target.closest(".map-region");
    if (!node) return;
    selected = event.dataTransfer.getData("text/plain") || selected;
    attempt(node.dataset.id);
  });
  bindActions(host, { next: newRound });
  newRound();
}
