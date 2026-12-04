/** Small deterministic quiz primitives shared by subject tools. */

export function normalizeAnswer(value, { lower = true, removeSpaces = false } = {}) {
  let text = String(value ?? "").trim();
  if (lower) text = text.toLowerCase();
  if (removeSpaces) text = text.replace(/\s+/g, "");
  return text.replace(/[，。；：、！？"'“”‘’]/g, "").replace(/\s+/g, " ").trim();
}

export function isCorrect(question, value) {
  const accepts = question.accept || question.answers || [question.answer];
  const normalized = normalizeAnswer(value, question.normalize || {});
  return accepts.some((answer) => normalizeAnswer(answer, question.normalize || {}) === normalized);
}

export function questionPool(items, count = 6) {
  const pool = [...items];
  for (let index = pool.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}

export class QuizSession {
  constructor({ questions, onFinish, onAnswer }) {
    this.questions = questions;
    this.index = 0;
    this.correct = 0;
    this.answered = false;
    this.onFinish = onFinish;
    this.onAnswer = onAnswer;
  }

  get current() {
    return this.questions[this.index] || null;
  }

  get total() {
    return this.questions.length;
  }

  submit(answer) {
    if (this.answered || !this.current) return null;
    this.answered = true;
    const correct = isCorrect(this.current, answer);
    if (correct) this.correct += 1;
    this.onAnswer?.({ question: this.current, answer, correct, index: this.index });
    return { correct, correctAnswer: this.current.answer, explanation: this.current.explanation || "" };
  }

  next() {
    if (!this.answered) return false;
    this.answered = false;
    this.index += 1;
    if (this.index >= this.questions.length) {
      this.onFinish?.({ correct: this.correct, total: this.questions.length });
      return false;
    }
    return true;
  }

  reset(questions = this.questions) {
    this.questions = questions;
    this.index = 0;
    this.correct = 0;
    this.answered = false;
  }
}
