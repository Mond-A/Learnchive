/** Persist compact subject practice summaries through the existing user account. */

import { api } from "../../api.js";
import { showToast } from "../../components/toast.js";

const LOCAL_KEY = "studyflow.subject-progress.v1";

function readLocal() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]");
  } catch {
    return [];
  }
}

function writeLocal(records) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(records.slice(0, 200)));
  } catch {
    // Local progress is a convenience; never break the tool if storage is full.
  }
}

export async function recordAttempt({ subject, tool, correct = 0, total = 1, detail = {} }) {
  const payload = {
    subject,
    tool,
    correct: Math.max(0, Math.min(Number(correct) || 0, Number(total) || 1)),
    total: Math.max(1, Number(total) || 1),
    detail,
  };
  if (window.__STUDYFLOW_GUEST__) {
    const records = readLocal();
    records.unshift({ ...payload, created_at: new Date().toISOString() });
    writeLocal(records);
    return null;
  }
  try {
    return await api.post("/subjects/progress", payload);
  } catch (error) {
    // Keep a local audit trail if the network is unavailable. The UI labels it
    // as local rather than pretending it reached the account.
    const records = readLocal();
    records.unshift({ ...payload, local_only: true, created_at: new Date().toISOString() });
    writeLocal(records);
    console.warn("Subject progress saved locally", error);
    return null;
  }
}

export async function getProgress(subject) {
  if (window.__STUDYFLOW_GUEST__) {
    const records = readLocal();
    return summarizeLocal(subject ? records.filter((record) => record.subject === subject) : records);
  }
  try {
    const response = await api.get("/subjects/progress", subject ? { subject } : undefined);
    return response.data;
  } catch (error) {
    console.warn("Subject progress unavailable", error);
    return summarizeLocal(readLocal());
  }
}

function summarizeLocal(records) {
  const bySubject = {};
  const byTool = [];
  const tools = new Map();
  records.forEach((record) => {
    const subjectBucket = bySubject[record.subject] || (bySubject[record.subject] = {
      attempts: 0, correct: 0, total: 0, accuracy: 0,
    });
    subjectBucket.attempts += 1;
    subjectBucket.correct += record.correct;
    subjectBucket.total += record.total;
    const key = `${record.subject}/${record.tool}`;
    const item = tools.get(key) || { subject: record.subject, tool: record.tool, attempts: 0, correct: 0, total: 0 };
    item.attempts += 1;
    item.correct += record.correct;
    item.total += record.total;
    tools.set(key, item);
  });
  Object.values(bySubject).forEach((bucket) => {
    bucket.accuracy = bucket.total ? Math.round(bucket.correct / bucket.total * 1000) / 10 : 0;
  });
  tools.forEach((item) => {
    byTool.push({ ...item, accuracy: item.total ? Math.round(item.correct / item.total * 1000) / 10 : 0 });
  });
  return {
    by_subject: bySubject,
    by_tool: byTool,
    recent: records.slice(0, 20),
    total_attempts: records.length,
    local_only: true,
  };
}

export async function addError({ subject, question, studentAnswer = "", correctAnswer = "", analysis = "", knowledgePoints = [], source = "subject-tool" }) {
  if (window.__STUDYFLOW_GUEST__) {
    showToast("访客模式的错题不会写入账户；登录后可保存到错题本。", "info");
    return null;
  }
  try {
    const response = await api.post("/errors", {
      subject,
      question,
      student_answer: studentAnswer,
      correct_answer: correctAnswer,
      analysis,
      knowledge_points: knowledgePoints,
      source,
    });
    showToast("已加入错题本", "success");
    return response.data;
  } catch (error) {
    showToast(error.message || "错题保存失败", "error");
    return null;
  }
}

export async function addFlashcard({ front, back, subject }) {
  if (window.__STUDYFLOW_GUEST__) {
    showToast("访客模式暂不写入账户闪卡。", "info");
    return null;
  }
  try {
    const response = await api.post("/flashcards", { front, back, subject });
    showToast("已加入记忆闪卡", "success");
    return response.data;
  } catch (error) {
    showToast(error.message || "闪卡保存失败", "error");
    return null;
  }
}
