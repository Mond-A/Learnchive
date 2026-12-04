import { loadJSON } from "../shared/data-loader.js";
import { toolHeader, bindActions, setFeedback } from "../shared/tool-shell.js";
import { normalizeAnswer } from "../shared/quiz-engine.js";
import { escapeHTML } from "../../ui.js";

let hostRef = null;
let contextRef = null;
let questions = [];
let pool = [];
let index = 0;
let current = null;
let answered = false;
let mode = "choice";
let category = "all";
let difficulty = "all";

export async function render(host, ctx) {
  hostRef = host;
  contextRef = ctx;
  questions = await loadJSON("/data/subjects/english/cloze.json");
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "语境填空 Contextual Cloze",
    subtitle: "先读完整语境，再判断词义、搭配或语法形式；答案唯一性由本地规则校验。",
    actions: `<button class="btn btn-secondary" data-action="next">下一题</button>`,
  })}
  <div class="subject-grid">
    <section class="subject-panel">
      <div class="subject-grid cols-3">
        <label class="subject-field"><span>分类</span><select class="input" id="cloze-category"><option value="all">全部</option><option value="词汇">词汇</option><option value="语法">语法</option><option value="阅读">阅读</option></select></label>
        <label class="subject-field"><span>难度</span><select class="input" id="cloze-difficulty"><option value="all">全部</option><option value="2">基础</option><option value="3">进阶</option></select></label>
        <label class="subject-field"><span>作答方式</span><select class="input" id="cloze-mode"><option value="choice">选择题</option><option value="input">输入题</option></select></label>
      </div>
      <div class="subject-quiz-meta"><span id="cloze-progress">1 / 1</span><span id="cloze-score">0 正确</span></div>
      <div id="cloze-question" class="subject-panel"></div>
      <div id="cloze-answer"></div>
      <div class="subject-feedback" id="cloze-feedback" hidden></div>
    </section>
    <aside class="subject-panel">
      <h2>语境线索</h2>
      <div id="cloze-clue" class="subject-math-readout">先读完整句子，注意时间词、转折词和搭配。</div>
      <h3>干扰项分析</h3>
      <div id="cloze-distractors" class="subject-math-readout"></div>
      <div class="subject-toolbar"><button class="btn btn-secondary" data-action="add-error">加入错题本</button><button class="btn btn-secondary" data-action="flashcard">加入闪卡</button></div>
    </aside>
  </div>`;
  bindControls();
  bindActions(host, {
    next: () => { index += 1; if (index >= pool.length) index = 0; setQuestion(); },
    "add-error": addError,
    flashcard: addFlashcard,
  });
  refill();
}

export function cleanup() {
  hostRef = null;
  contextRef = null;
}

function refill() {
  const filtered = questions.filter((question) =>
    (category === "all" || question.category === category) &&
    (difficulty === "all" || String(question.difficulty) === difficulty)
  );
  pool = filtered.length ? filtered : questions;
  index = 0;
  setQuestion();
}

function bindControls() {
  hostRef.querySelector("#cloze-category").addEventListener("change", (event) => { category = event.target.value; refill(); });
  hostRef.querySelector("#cloze-difficulty").addEventListener("change", (event) => { difficulty = event.target.value; refill(); });
  hostRef.querySelector("#cloze-mode").addEventListener("change", (event) => { mode = event.target.value; setQuestion(); });
}

function setQuestion() {
  if (!pool.length) return;
  current = pool[index % pool.length];
  answered = false;
  const questionNode = hostRef.querySelector("#cloze-question");
  const blanked = escapeHTML(current.context).replace("______", `<span class="subject-cloze-blank-wrap"><input class="subject-cloze-blank" id="cloze-input" autocomplete="off" spellcheck="false" aria-label="填空答案"></span>`);
  questionNode.innerHTML = `<p class="field-hint">${escapeHTML(current.category)} · 难度 ${current.difficulty}/3</p><div class="subject-poem-text">${blanked}</div>
    <div id="cloze-choice-options" class="subject-toolbar">${mode === "choice" ? current.choices.map((choice) => `<button class="btn btn-secondary" data-choice="${escapeHTML(choice)}">${escapeHTML(choice)}</button>`).join("") : ""}</div>
    <div class="subject-toolbar"><button class="btn btn-primary" data-action="submit-cloze">提交</button><button class="btn btn-secondary" data-action="show-clue">提示</button></div>`;
  hostRef.querySelector("#cloze-progress").textContent = `${(index % pool.length) + 1} / ${pool.length}`;
  hostRef.querySelector("#cloze-answer").innerHTML = "";
  hostRef.querySelector("#cloze-feedback").hidden = true;
  hostRef.querySelector("#cloze-clue").textContent = "先读完整句子，注意时间词、转折词和搭配。";
  hostRef.querySelector("#cloze-distractors").textContent = "提交后显示干扰项分析。";
  questionNode.querySelector("[data-action='show-clue']").addEventListener("click", () => {
    hostRef.querySelector("#cloze-clue").textContent = current.clue;
  });
  questionNode.querySelector("[data-action='submit-cloze']").addEventListener("click", submit);
  questionNode.querySelectorAll("[data-choice]").forEach((button) => button.addEventListener("click", () => {
    const input = hostRef.querySelector("#cloze-input");
    if (input) input.value = button.dataset.choice;
  }));
  if (mode === "choice") {
    questionNode.querySelector("#cloze-choice-options").hidden = false;
  }
}

function submit() {
  if (answered) return;
  answered = true;
  const input = hostRef.querySelector("#cloze-input");
  const value = input?.value || "";
  const right = normalizeAnswer(value) === normalizeAnswer(current.answer);
  const answerNode = hostRef.querySelector("#cloze-answer");
  answerNode.innerHTML = `<div class="subject-panel"><h3>${right ? "正确" : "再检查一下"}</h3><p><strong>答案：${escapeHTML(current.answer)}</strong></p><p>${escapeHTML(current.explanation)}</p><p class="field-hint">${escapeHTML(current.clue)}</p></div>`;
  hostRef.querySelector("#cloze-clue").textContent = current.clue;
  hostRef.querySelector("#cloze-distractors").innerHTML = current.distractors.map((item) => `<div>${escapeHTML(item)}</div>`).join("");
  setFeedback(hostRef, "#cloze-feedback", right ? "答案正确。" : "答案不正确，结合解释再看一遍。", right ? "success" : "warning");
  hostRef.querySelector("#cloze-score").textContent = `${right ? "1" : "0"} 正确 · 本次`;
  contextRef.recordAttempt({ subject: "english", tool: "cloze", correct: right ? 1 : 0, total: 1, detail: { id: current.id, category: current.category } });
  if (!right) addError();
}

function addError() {
  if (!current) return;
  contextRef.addError({
    subject: "英语",
    question: current.context,
    studentAnswer: hostRef.querySelector("#cloze-input")?.value || "（未作答）",
    correctAnswer: current.answer,
    analysis: current.explanation,
    knowledgePoints: [current.category, "语境填空"],
    source: "subject-tool:cloze",
  });
}

function addFlashcard() {
  if (!current) return;
  contextRef.addFlashcard({ front: current.context, back: `${current.answer} —— ${current.explanation}`, subject: "英语" });
}
