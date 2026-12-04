import { toolHeader, field, setFeedback, bindActions } from "../shared/tool-shell.js";
import { renderAiAssist } from "../shared/ai-assist.js";
import { normalizeAnswer } from "../shared/quiz-engine.js";

let hostRef = null;
let contextRef = null;

export function renderErrorCoach(host, ctx) {
  hostRef = host;
  contextRef = ctx;
  host.innerHTML = `${toolHeader({
    subject: ctx.subject, tool: ctx.tool,
    title: "数学错题步骤分析",
    subtitle: "先写自己的过程，再让 AI 帮你定位思路问题。计算结果仍以题目条件和你自己的验算为准。",
  })}
  <div class="subject-grid">
    <section class="subject-panel">
      <h2>题目与过程</h2>
      ${field({ label: "题目", id: "err-question", type: "textarea", value: "解方程：2x + 3 = 11", hint: "可以输入文字、方程或几何题描述。" })}
      ${field({ label: "你的解题过程", id: "err-attempt", type: "textarea", value: "2x = 11 + 3 = 14，所以 x = 7。", hint: "写出每一步，AI 才能分析思路。" })}
      ${field({ label: "你得到的答案（可选）", id: "err-expected", value: "x = 4", hint: "用于本地答案对照，不作 AI 事实来源。" })}
      <div class="subject-toolbar">
        <button class="btn btn-primary" data-action="check">本地对照答案</button>
        <button class="btn btn-secondary" data-action="add-error">加入错题本</button>
      </div>
      <div class="subject-feedback" id="err-feedback" hidden></div>
      <div id="err-ai-slot" class="subject-ai-slot"></div>
    </section>
    <section class="subject-panel">
      <h2>分析原则</h2>
      <ul>
        <li>先检查移项、去括号、合并同类项和符号。</li>
        <li>把解代回原方程，左右两边相等才是正确答案。</li>
        <li>AI 的解释是学习提示，不代替老师的最终批改。</li>
      </ul>
      <p class="field-hint">本页不会把 AI 生成的内容直接写入“权威题库”。加入错题本前请核对答案。</p>
    </section>
  </div>`;
  bindActions(host, {
    check: checkAnswer,
    "add-error": addError,
  });
  const aiSlot = host.querySelector("#err-ai-slot");
  renderAiAssist(aiSlot, {
    subject: "数学",
    tool: "error",
    question: host.querySelector("#err-question").value,
    attempt: host.querySelector("#err-attempt").value,
    context: "请重点检查移项、符号和验算步骤。",
    label: "AI 分析我的步骤",
  });
}

function checkAnswer() {
  const question = hostRef.querySelector("#err-question").value.trim();
  const attempt = hostRef.querySelector("#err-attempt").value.trim();
  const expected = hostRef.querySelector("#err-expected").value.trim();
  if (!question || !attempt) {
    setFeedback(hostRef, "#err-feedback", "请先填写题目和解题过程。", "warning");
    return;
  }
  if (!expected) {
    setFeedback(hostRef, "#err-feedback", "已记录过程。填写参考答案后可做本地对照。", "info");
    return;
  }
  const ok = normalizeAnswer(attempt, { removeSpaces: true }).includes(normalizeAnswer(expected, { removeSpaces: true }));
  setFeedback(hostRef, "#err-feedback", ok ? "答案文本与参考值一致；请再代回原题验算。" : "答案文本与参考值不一致，先检查移项和符号。", ok ? "success" : "warning");
  contextRef.recordAttempt({ subject: "math", tool: "error", correct: ok ? 1 : 0, total: 1, detail: { question, expected } });
}

function addError() {
  const question = hostRef.querySelector("#err-question").value.trim();
  const attempt = hostRef.querySelector("#err-attempt").value.trim();
  const expected = hostRef.querySelector("#err-expected").value.trim();
  if (!question) {
    setFeedback(hostRef, "#err-feedback", "题目不能为空。", "warning");
    return;
  }
  contextRef.addError({
    subject: "数学",
    question,
    studentAnswer: attempt || "（未填写）",
    correctAnswer: expected || "（待核对）",
    analysis: "由学科工具记录，待结合原题和老师讲解核对。",
    knowledgePoints: ["数学错题"],
    source: "subject-tool:error",
  });
}

export function cleanupErrorCoach() {
  hostRef = null;
  contextRef = null;
}
