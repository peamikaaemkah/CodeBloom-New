// Question formats: MULTIPLE_CHOICE, MATCHING and FILL_IN_BLANK.
// One place that knows how each format is stored, shown to learners, graded and revealed,
// so the quiz rounds, the question bank and the admin pages treat them the same way.
//
// Storage (question.question_data / question.correct_answer):
//   MULTIPLE_CHOICE  data {choices:[...]}                 answer {answer:"A"}
//   MATCHING         data {pairs:[{left,right}, ...]}      answer {pairs:[[left,right], ...]}
//   FILL_IN_BLANK    data {}                               answer {answers:["Class", ...], case_sensitive:false}
// Scoring: each question is worth 1 point. Multiple choice and fill in the blank are right or wrong;
// matching earns the share of pairs matched correctly (e.g. 3 of 4 pairs = 0.75). Quiz scores and
// topic knowledge add up these points. "is_passed" stays true only when every pair is right.
const crypto = require("crypto");
const { OPTION_KEYS, getChoices, resolveCorrectKey, formatOptions, isValidOptionKey } = require("./quiz.service");

const QUESTION_TYPES = ["MULTIPLE_CHOICE", "MATCHING", "FILL_IN_BLANK"];
const TYPE_LABELS = { MULTIPLE_CHOICE: "ปรนัย", MATCHING: "จับคู่", FILL_IN_BLANK: "เติมคำ" };
const MAX_FILL_LENGTH = 200;

/* --------------------------------------------------------------- matching */

function matchingPairs(question) {
  const fromAnswer = question?.correctAnswer?.pairs;
  if (Array.isArray(fromAnswer) && fromAnswer.length) {
    return fromAnswer.map((p) => ({ left: String(p?.[0] ?? ""), right: String(p?.[1] ?? "") }));
  }
  const fromData = question?.questionData?.pairs;
  return Array.isArray(fromData) ? fromData.map((p) => ({ left: String(p?.left ?? ""), right: String(p?.right ?? "") })) : [];
}

// Opaque, stable id for a right-hand item, so the client never sees which right belongs to which left
function rightKey(question, rightText) {
  return crypto.createHash("sha1").update(`${question.questionId}:${rightText}`).digest("hex").slice(0, 10);
}

function matchingView(question) {
  const pairs = matchingPairs(question);
  const right = pairs
    .map((p) => ({ key: rightKey(question, p.right), text: p.right }))
    .sort((a, b) => (a.key < b.key ? -1 : 1));
  return { left: pairs.map((p, i) => ({ index: i, text: p.left })), right };
}

function correctMatches(question) {
  const out = {};
  matchingPairs(question).forEach((p, i) => (out[i] = rightKey(question, p.right)));
  return out;
}

/* ---------------------------------------------------------- fill in blank */

function fillAnswers(question) {
  const list = question?.correctAnswer?.answers;
  return Array.isArray(list) ? list.map((a) => String(a)).filter((a) => a.trim()) : [];
}

function normalizeFill(value, caseSensitive) {
  const s = String(value ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  return caseSensitive ? s : s.toLowerCase();
}

/* ------------------------------------------------------------ public API */

/** Learner view of the format-specific part of a question (never the answer). */
function formatAnswerParts(question) {
  switch (question.questionType) {
    case "MATCHING":
      return { options: [], matching: matchingView(question) };
    case "FILL_IN_BLANK":
      return { options: [] };
    default:
      return { options: formatOptions(question) };
  }
}

/**
 * Checks a learner's answer. body: {selectedOption} | {matches:{leftIndex: rightKey}} | {answerText}.
 * Returns {error} for a malformed answer, else {isCorrect, submittedAnswer, detail}.
 */
function gradeAnswer(question, body = {}) {
  switch (question.questionType) {
    case "MATCHING": {
      const pairs = matchingPairs(question);
      const raw = body.matches;
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { error: "กรุณาจับคู่คำตอบให้ครบทุกข้อ" };
      const valid = new Set(pairs.map((p) => rightKey(question, p.right)));
      const matches = {};
      for (let i = 0; i < pairs.length; i++) {
        const key = raw[i] ?? raw[String(i)];
        if (typeof key !== "string" || !valid.has(key)) return { error: "กรุณาจับคู่คำตอบให้ครบทุกข้อ" };
        matches[i] = key;
      }
      const right = correctMatches(question);
      const correctPairs = pairs.filter((_, i) => matches[i] === right[i]).length;
      const credit = pairs.length ? Math.round((correctPairs / pairs.length) * 10000) / 10000 : 0;
      return {
        isCorrect: pairs.length > 0 && correctPairs === pairs.length,
        credit,
        submittedAnswer: { matches, correct_pairs: correctPairs, total_pairs: pairs.length, credit },
        detail: { correct_pairs: correctPairs, total_pairs: pairs.length },
      };
    }
    case "FILL_IN_BLANK": {
      const text = typeof body.answerText === "string" ? body.answerText : typeof body.answer === "string" ? body.answer : null;
      if (text === null || !text.trim()) return { error: "กรุณาพิมพ์คำตอบ" };
      if (text.length > MAX_FILL_LENGTH) return { error: `คำตอบยาวได้ไม่เกิน ${MAX_FILL_LENGTH} ตัวอักษร` };
      const caseSensitive = question.correctAnswer?.case_sensitive === true;
      const given = normalizeFill(text, caseSensitive);
      const isCorrect = fillAnswers(question).some((a) => normalizeFill(a, caseSensitive) === given);
      return { isCorrect, credit: isCorrect ? 1 : 0, submittedAnswer: { answer_text: text.trim() }, detail: {} };
    }
    default: {
      const selected = typeof body.selectedOption === "string" ? body.selectedOption.toUpperCase() : null;
      if (!isValidOptionKey(question, selected)) return { error: "ตัวเลือกคำตอบไม่ถูกต้อง" };
      const correctKey = resolveCorrectKey(question);
      const isCorrect = correctKey !== null && selected === correctKey;
      return {
        isCorrect,
        credit: isCorrect ? 1 : 0,
        submittedAnswer: { selected_option: selected, answer_text: String(getChoices(question)[selected.charCodeAt(0) - 65] ?? "") },
        detail: {},
      };
    }
  }
}

/**
 * Points (0-1) one saved answer is worth. Matching gives partial credit for the pairs matched
 * correctly (team decision, 16 Dec 2026); other formats are 1 or 0. No answer = 0.
 */
function creditOf(submission) {
  if (!submission) return 0;
  const c = submission.submittedAnswer?.credit;
  if (typeof c === "number" && c >= 0 && c <= 1) return c;
  return submission.submissionResult?.isPassed ? 1 : 0;
}

/** What to show after an answer is checked (Exercise / question bank). */
function revealAnswer(question) {
  switch (question.questionType) {
    case "MATCHING":
      return { correct_option: null, correct_matches: correctMatches(question) };
    case "FILL_IN_BLANK":
      return { correct_option: null, correct_answers: fillAnswers(question) };
    default:
      return { correct_option: resolveCorrectKey(question) };
  }
}

/** The learner's saved answer in the shape the quiz page restores. */
function savedAnswerOf(submission) {
  const a = submission?.submittedAnswer;
  if (!a) return { selected_option: null, submitted_answer: null };
  return {
    selected_option: a.selected_option ?? null,
    submitted_answer: a.matches ? { matches: a.matches } : a.selected_option ? null : a.answer_text != null ? { answer_text: a.answer_text } : null,
  };
}

/** Short answer text for the AI hint prompt (never includes the correct answer). */
function promptParts(question) {
  if (question.questionType === "MATCHING") {
    const v = matchingView(question);
    return `จับคู่รายการซ้ายกับขวา\nซ้าย: ${v.left.map((l) => l.text).join(" | ")}\nขวา: ${v.right.map((r) => r.text).join(" | ")}`;
  }
  if (question.questionType === "FILL_IN_BLANK") return "เติมคำในช่องว่าง (พิมพ์คำตอบ)";
  return getChoices(question).map((c, i) => `${OPTION_KEYS[i]}. ${c}`).join("\n");
}

/* --------------------------------------------------------- admin payloads */

/**
 * Builds {questionData, correctAnswer} for a new or edited question from the admin form.
 * Returns {error} on invalid input. MULTIPLE_CHOICE is left to the existing parser.
 */
function parseTypedAnswer(type, body, prevData = {}) {
  const base = { ...prevData };
  delete base.choices;
  delete base.pairs;
  if (type === "MATCHING") {
    const raw = Array.isArray(body.pairs) ? body.pairs : [];
    const pairs = raw
      .map((p) => ({ left: String(p?.left ?? "").trim(), right: String(p?.right ?? "").trim() }))
      .filter((p) => p.left || p.right);
    if (pairs.length < 2) return { error: "ข้อสอบจับคู่ต้องมีอย่างน้อย 2 คู่" };
    if (pairs.length > 10) return { error: "ข้อสอบจับคู่มีได้ไม่เกิน 10 คู่" };
    if (pairs.some((p) => !p.left || !p.right)) return { error: "กรุณากรอกทั้งฝั่งซ้ายและขวาให้ครบทุกคู่" };
    if (new Set(pairs.map((p) => p.left)).size !== pairs.length) return { error: "ข้อความฝั่งซ้ายต้องไม่ซ้ำกัน" };
    if (new Set(pairs.map((p) => p.right)).size !== pairs.length) return { error: "ข้อความฝั่งขวาต้องไม่ซ้ำกัน" };
    return {
      questionData: { ...base, pairs },
      correctAnswer: { pairs: pairs.map((p) => [p.left, p.right]) },
    };
  }
  if (type === "FILL_IN_BLANK") {
    const raw = Array.isArray(body.accepted_answers) ? body.accepted_answers : [];
    const answers = [...new Set(raw.map((a) => String(a ?? "").replace(/\s+/g, " ").trim()).filter(Boolean))];
    if (!answers.length) return { error: "กรุณากำหนดคำตอบที่ยอมรับได้อย่างน้อย 1 คำตอบ" };
    if (answers.length > 10) return { error: "กำหนดคำตอบที่ยอมรับได้ไม่เกิน 10 แบบ" };
    if (answers.some((a) => a.length > MAX_FILL_LENGTH)) return { error: `คำตอบยาวได้ไม่เกิน ${MAX_FILL_LENGTH} ตัวอักษร` };
    return {
      questionData: base,
      correctAnswer: { answers, case_sensitive: body.case_sensitive === true },
    };
  }
  return { error: "ประเภทข้อสอบไม่ถูกต้อง" };
}

/** Admin view of the format-specific answer fields. */
function adminAnswerParts(question) {
  if (question.questionType === "MATCHING") return { pairs: matchingPairs(question) };
  if (question.questionType === "FILL_IN_BLANK") {
    return { accepted_answers: fillAnswers(question), case_sensitive: question.correctAnswer?.case_sensitive === true };
  }
  return {};
}

module.exports = {
  QUESTION_TYPES,
  TYPE_LABELS,
  formatAnswerParts,
  gradeAnswer,
  revealAnswer,
  savedAnswerOf,
  creditOf,
  promptParts,
  parseTypedAnswer,
  adminAnswerParts,
  normalizeFill,
};
