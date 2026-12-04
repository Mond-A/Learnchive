import { loadJSON } from "../shared/data-loader.js";
import { toolHeader, bindActions, setFeedback, stage } from "../shared/tool-shell.js";
import { normalizeAnswer } from "../shared/quiz-engine.js";
import { escapeHTML } from "../../ui.js";

let hostRef = null;
let contextRef = null;
let poems = [];
let prose = [];
let classical = [];
let activePoem = null;

export async function render(host, ctx) {
  hostRef = host;
  contextRef = ctx;
  [poems, prose, classical] = await Promise.all([
    loadJSON("/data/subjects/chinese/poems.json"),
    loadJSON("/data/subjects/chinese/prose.json"),
    loadJSON("/data/subjects/chinese/classical.json"),
  ]);
  if (ctx.tool.id === "poetry") renderPoetry();
  else if (ctx.tool.id === "classical") renderClassical();
  else renderAppreciation();
}

export function cleanup() {
  hostRef = null;
  contextRef = null;
  activePoem = null;
}

function renderPoetry() {
  activePoem = poems[0];
  hostRef.innerHTML = `${toolHeader({
    subject: contextRef.subject, tool: contextRef.tool,
    title: "古诗词学习",
    subtitle: "浏览公版诗词，按教材范围筛选；上下句、默写和错字复习都由本地判题。",
    actions: `<button class="btn btn-secondary" data-action="random">随机抽查</button>`,
  })}
  <div class="subject-grid">
    <section class="subject-panel">
      <div class="subject-grid">
        <label class="subject-field"><span>教材范围</span><select class="input" id="poem-grade"><option value="all">全部</option><option value="7">七年级</option><option value="8">八年级</option><option value="9">九年级</option></select></label>
        <label class="subject-field"><span>主题</span><select class="input" id="poem-theme"><option value="all">全部</option>${[...new Set(poems.map((poem) => poem.theme))].map((theme) => `<option value="${theme}">${theme}</option>`).join("")}</select></label>
        <label class="subject-field"><span>作者</span><select class="input" id="poem-author"><option value="all">全部</option>${[...new Set(poems.map((poem) => poem.author))].map((author) => `<option value="${author}">${author}</option>`).join("")}</select></label>
        <label class="subject-field"><span>朝代</span><select class="input" id="poem-dynasty"><option value="all">全部</option>${[...new Set(poems.map((poem) => poem.dynasty))].map((dynasty) => `<option value="${dynasty}">${dynasty}</option>`).join("")}</select></label>
      </div>
      <div class="subject-poem-list" id="poem-list"></div>
    </section>
    <section class="subject-panel">
      <div id="poem-detail"></div>
    </section>
  </div>`;
  hostRef.querySelector("#poem-grade").addEventListener("change", renderPoemList);
  hostRef.querySelector("#poem-theme").addEventListener("change", renderPoemList);
  hostRef.querySelector("#poem-author").addEventListener("change", renderPoemList);
  hostRef.querySelector("#poem-dynasty").addEventListener("change", renderPoemList);
  bindActions(hostRef, {
    random: () => { activePoem = poems[Math.floor(Math.random() * poems.length)]; renderPoemDetail(); },
  });
  renderPoemList();
}

function filterPoems() {
  const grade = hostRef.querySelector("#poem-grade")?.value || "all";
  const theme = hostRef.querySelector("#poem-theme")?.value || "all";
  const author = hostRef.querySelector("#poem-author")?.value || "all";
  const dynasty = hostRef.querySelector("#poem-dynasty")?.value || "all";
  return poems.filter((poem) => (grade === "all" || String(poem.grade) === grade) && (theme === "all" || poem.theme === theme) && (author === "all" || poem.author === author) && (dynasty === "all" || poem.dynasty === dynasty));
}

function renderPoemList() {
  const list = hostRef.querySelector("#poem-list");
  const items = filterPoems();
  if (!items.some((poem) => poem.id === activePoem?.id)) activePoem = items[0] || poems[0];
  list.innerHTML = items.map((poem) => `<button class="subject-poem-item ${poem.id === activePoem?.id ? "is-active" : ""}" data-poem="${poem.id}"><strong>${escapeHTML(poem.title)}</strong><span>${escapeHTML(poem.author)} · ${escapeHTML(poem.dynasty)} · ${escapeHTML(poem.textbook)}</span></button>`).join("");
  list.querySelectorAll("[data-poem]").forEach((button) => button.addEventListener("click", () => {
    activePoem = poems.find((poem) => poem.id === button.dataset.poem);
    renderPoemList();
    renderPoemDetail();
  }));
  renderPoemDetail();
}

function renderPoemDetail() {
  if (!activePoem) return;
  const node = hostRef.querySelector("#poem-detail");
  const blankIndex = Math.floor(Math.random() * activePoem.lines.length);
  const displayLines = activePoem.lines.map((line, index) => index === blankIndex
    ? `<span class="subject-cloze-blank-wrap"><input class="subject-cloze-blank" id="poem-blank" aria-label="填空" autocomplete="off"></span>`
    : escapeHTML(line)).join("<br>");
  node.innerHTML = `<div class="subject-stage-head"><div><h2>${escapeHTML(activePoem.title)}</h2><p class="field-hint">${escapeHTML(activePoem.author)} · ${escapeHTML(activePoem.dynasty)} · ${escapeHTML(activePoem.textbook)}</p></div><button class="btn btn-secondary" data-action="new-blank">换一处填空</button></div>
    <div class="subject-poem-text">${displayLines}</div>
    <div class="subject-toolbar"><button class="btn btn-primary" data-action="check-poem">检查填空</button><button class="btn btn-secondary" data-action="show-poem">显示答案</button><button class="btn btn-secondary" data-action="poem-flashcard">加入闪卡</button></div>
    <div class="subject-feedback" id="poem-feedback" hidden></div>
    <p class="field-hint">答案：${escapeHTML(activePoem.lines[blankIndex])}</p>
    <details class="subject-panel"><summary>注释与来源</summary><p>${activePoem.notes.map(escapeHTML).join("；")}</p><p>来源：${escapeHTML(activePoem.source)} · ${escapeHTML(activePoem.license)}</p></details>`;
  node.querySelector("[data-action='new-blank']")?.addEventListener("click", renderPoemDetail);
  node.querySelector("[data-action='check-poem']")?.addEventListener("click", () => {
    const input = node.querySelector("#poem-blank");
    const right = normalizeAnswer(input.value, { removeSpaces: true }) === normalizeAnswer(activePoem.lines[blankIndex], { removeSpaces: true });
    setFeedback(hostRef, "#poem-feedback", right ? "填写正确。" : `还不正确，答案是「${activePoem.lines[blankIndex]}」。`, right ? "success" : "warning");
    contextRef.recordAttempt({ subject: "chinese", tool: "poetry", correct: right ? 1 : 0, total: 1, detail: { poem: activePoem.id } });
    if (!right) contextRef.addError({ subject: "语文", question: `补写《${activePoem.title}》中的诗句（${activePoem.author}）`, studentAnswer: input.value, correctAnswer: activePoem.lines[blankIndex], analysis: `原诗上下文：${activePoem.lines.join("；")}`, knowledgePoints: ["古诗词默写"], source: "subject-tool:poetry" });
  });
  node.querySelector("[data-action='show-poem']")?.addEventListener("click", () => {
    const input = node.querySelector("#poem-blank");
    if (input) input.value = activePoem.lines[blankIndex];
  });
  node.querySelector("[data-action='poem-flashcard']")?.addEventListener("click", () => {
    contextRef.addFlashcard({ front: `《${activePoem.title}》名句`, back: activePoem.lines.join("；"), subject: "语文" });
  });
}

function renderAppreciation() {
  const all = [...poems, ...prose];
  let active = all[0];
  hostRef.innerHTML = `${toolHeader({
    subject: contextRef.subject, tool: contextRef.tool,
    title: "古诗文赏析",
    subtitle: "背景、内容、意象、手法和主旨分开呈现；解释为本项目教学改写，不冒充教材注释。",
  })}
  <div class="subject-grid">
    <section class="subject-panel"><div class="subject-poem-list" id="appreciation-list">${all.map((item) => `<button class="subject-poem-item" data-appreciation="${item.id}"><strong>${escapeHTML(item.title)}</strong><span>${escapeHTML(item.author)} · ${escapeHTML(item.dynasty)}</span></button>`).join("")}</div></section>
    <section class="subject-panel" id="appreciation-detail"></section>
  </div>`;
  const draw = (item) => {
    hostRef.querySelectorAll("[data-appreciation]").forEach((button) => button.classList.toggle("is-active", button.dataset.appreciation === item.id));
    hostRef.querySelector("#appreciation-detail").innerHTML = `<h2>${escapeHTML(item.title)}</h2><p class="field-hint">${escapeHTML(item.author)} · ${escapeHTML(item.dynasty)} · ${escapeHTML(item.textbook)}</p>
      <div class="subject-poem-text">${escapeHTML(item.text || (item.lines || []).join("\\n"))}</div>
      ${section("作者与时代", item.background)}
      ${section("主要内容", item.content)}
      ${section("意象与意境", item.imagery)}
      ${section("表现手法", item.technique)}
      ${section("情感主旨", item.emotion)}
      ${section("名句", (item.famous_lines || []).join("；"))}
      ${section("注释", (item.notes || []).join("；"))}
      <p class="field-hint">来源：${escapeHTML(item.source)} · ${escapeHTML(item.license)}</p>`;
  };
  hostRef.querySelectorAll("[data-appreciation]").forEach((button) => button.addEventListener("click", () => {
    active = all.find((item) => item.id === button.dataset.appreciation);
    draw(active);
  }));
  draw(active);
}

function section(title, text) {
  return text ? `<h3>${escapeHTML(title)}</h3><p>${escapeHTML(text)}</p>` : "";
}

function renderClassical() {
  let active = classical[0];
  hostRef.innerHTML = `${toolHeader({
    subject: contextRef.subject, tool: contextRef.tool,
    title: "文言文学习",
    subtitle: "逐句翻译、实词虚词、句式、断句和词义测验。原文为公版文本，译文与注释为本项目教学改写。",
  })}
  <div class="subject-grid">
    <section class="subject-panel"><div class="subject-poem-list" id="classical-list">${classical.map((item) => `<button class="subject-poem-item" data-classical="${item.id}"><strong>${escapeHTML(item.title)}</strong><span>${escapeHTML(item.author)} · ${escapeHTML(item.textbook)}</span></button>`).join("")}</div></section>
    <section class="subject-panel" id="classical-detail"></section>
  </div>`;
  const draw = (item) => {
    const unpunctuated = item.segments.map((segment) => segment.text.replace(/[，。！？；：、“”‘’]/g, "")).join("");
    const correct = item.segments.map((segment) => segment.text.replace(/[，。！？；：、“”‘’]/g, "")).join(" / ");
    const choices = [correct, item.segments.map((segment) => segment.text.replace(/[，。！？；：、“”‘’]/g, "")).slice(0, -1).join(" / "), item.segments.map((segment) => segment.text.replace(/[，。！？；：、“”‘’]/g, "")).slice(1).join(" / ")];
    hostRef.querySelectorAll("[data-classical]").forEach((button) => button.classList.toggle("is-active", button.dataset.classical === item.id));
    hostRef.querySelector("#classical-detail").innerHTML = `<h2>${escapeHTML(item.title)}</h2><p class="field-hint">${escapeHTML(item.author)} · ${escapeHTML(item.dynasty)} · ${escapeHTML(item.textbook)}</p>
      <div class="subject-toolbar"><button class="btn btn-secondary" data-action="toggle-translation">显示/隐藏译文</button><button class="btn btn-secondary" data-action="word-quiz">词义小测</button></div>
      <div id="classical-text" class="subject-classical-text">${item.segments.map((segment) => `<p>${escapeHTML(segment.text)}<span class="classical-translation" hidden>${escapeHTML(segment.translation)}</span></p>`).join("")}</div>
      <div class="subject-panel"><h3>实词、虚词和句式</h3><div>${item.words.map((word) => `<span class="subject-word-chip" title="${escapeHTML(word.type)}：${escapeHTML(word.meaning)}"><strong>${escapeHTML(word.term)}</strong>${escapeHTML(word.meaning)}</span>`).join("")}</div><ul>${item.patterns.map((pattern) => `<li><strong>${escapeHTML(pattern.name)}</strong>：${escapeHTML(pattern.example)} —— ${escapeHTML(pattern.note)}</li>`).join("")}</ul></div>
      <div class="subject-panel"><h3>断句练习</h3><p class="subject-classical-text">${escapeHTML(unpunctuated)}</p><div class="subject-toolbar"><select class="input" id="break-choice">${[...new Set(choices)].map((choice, index) => `<option value="${index}">选项 ${index + 1}</option>`).join("")}</select><button class="btn btn-primary" data-action="check-break">提交断句</button></div><p class="field-hint" id="break-preview">${escapeHTML([...new Set(choices)][0])}</p><div class="subject-feedback" id="break-feedback" hidden></div></div>
      <div class="subject-feedback" id="classical-feedback" hidden></div>
      <p class="field-hint">来源：${escapeHTML(item.source)} · ${escapeHTML(item.license)}</p>`;
    hostRef.querySelector("[data-action='toggle-translation']").addEventListener("click", () => {
      hostRef.querySelectorAll(".classical-translation").forEach((node) => { node.hidden = !node.hidden; });
    });
    hostRef.querySelector("[data-action='word-quiz']").addEventListener("click", () => wordQuiz(item));
    const uniqueChoices = [...new Set(choices)];
    const breakChoice = hostRef.querySelector("#break-choice");
    breakChoice.addEventListener("change", () => { hostRef.querySelector("#break-preview").textContent = uniqueChoices[Number(breakChoice.value)] || ""; });
    hostRef.querySelector("[data-action='check-break']").addEventListener("click", () => {
      const index = Number(breakChoice.value);
      const right = uniqueChoices[index] === correct;
      setFeedback(hostRef, "#break-feedback", right ? "断句正确。" : "断句不对，注意句意和虚词位置。", right ? "success" : "warning");
      contextRef.recordAttempt({ subject: "chinese", tool: "classical", correct: right ? 1 : 0, total: 1, detail: { text: item.id, exercise: "segmentation" } });
    });
  };
  hostRef.querySelectorAll("[data-classical]").forEach((button) => button.addEventListener("click", () => {
    active = classical.find((item) => item.id === button.dataset.classical);
    draw(active);
  }));
  draw(active);
}

function wordQuiz(item) {
  const word = item.words[Math.floor(Math.random() * item.words.length)];
  const others = classical.flatMap((entry) => entry.words).filter((candidate) => candidate.term !== word.term).sort(() => Math.random() - 0.5).slice(0, 3);
  const options = [word, ...others].sort(() => Math.random() - 0.5);
  hostRef.querySelector("#classical-feedback").innerHTML = `<div class="subject-panel"><h3>词义小测</h3><p>“${escapeHTML(word.term)}”在本篇中的意思是？</p><div class="subject-toolbar">${options.map((option, index) => `<button class="btn btn-secondary" data-word-option="${index}">${escapeHTML(option.meaning)}</button>`).join("")}</div><div id="word-quiz-result"></div></div>`;
  hostRef.querySelector("#classical-feedback").hidden = false;
  hostRef.querySelectorAll("[data-word-option]").forEach((button, index) => button.addEventListener("click", () => {
    const right = options[index].term === word.term && options[index].meaning === word.meaning;
    hostRef.querySelector("#word-quiz-result").innerHTML = `<p><strong>${right ? "正确。" : `正确答案：${escapeHTML(word.meaning)}。`}</strong></p><p>${escapeHTML(word.type)}</p>`;
    contextRef.recordAttempt({ subject: "chinese", tool: "classical", correct: right ? 1 : 0, total: 1, detail: { text: item.id, exercise: "word" } });
    if (!right) contextRef.addError({ subject: "语文", question: `《${item.title}》中“${word.term}”的含义`, studentAnswer: options[index].meaning, correctAnswer: word.meaning, analysis: `${word.type}；出自《${item.title}》。`, knowledgePoints: ["文言实词", "文言文"], source: "subject-tool:classical" });
  }));
}
