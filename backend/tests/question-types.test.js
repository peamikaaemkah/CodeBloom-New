const test = require("node:test");
const assert = require("node:assert/strict");
const { gradeAnswer, formatAnswerParts, parseTypedAnswer, creditOf } = require("../src/services/question-types.service");

const matching = {
  questionId: 7,
  questionType: "MATCHING",
  questionData: {},
  correctAnswer: { pairs: [["Class", "แม่แบบ"], ["Object", "สิ่งที่สร้างจาก Class"], ["Method", "พฤติกรรม"], ["Attribute", "คุณสมบัติ"]] },
};
const fill = { questionId: 8, questionType: "FILL_IN_BLANK", questionData: {}, correctAnswer: { answers: ["Class", "คลาส"] } };

test("Matching: learner view hides which right item belongs to which left", () => {
  const view = formatAnswerParts(matching).matching;
  assert.deepEqual(view.left.map((l) => l.text), ["Class", "Object", "Method", "Attribute"]);
  assert.equal(view.right.length, 4);
  assert.ok(view.right.every((r) => /^[a-f0-9]{10}$/.test(r.key)));
});

test("Matching: partial credit = share of pairs matched correctly", () => {
  const key = Object.fromEntries(formatAnswerParts(matching).matching.right.map((r) => [r.text, r.key]));
  const all = gradeAnswer(matching, { matches: { 0: key["แม่แบบ"], 1: key["สิ่งที่สร้างจาก Class"], 2: key["พฤติกรรม"], 3: key["คุณสมบัติ"] } });
  assert.equal(all.isCorrect, true);
  assert.equal(all.credit, 1);
  const three = gradeAnswer(matching, { matches: { 0: key["แม่แบบ"], 1: key["สิ่งที่สร้างจาก Class"], 2: key["คุณสมบัติ"], 3: key["พฤติกรรม"] } });
  assert.equal(three.isCorrect, false);
  assert.equal(three.credit, 0.5);
  assert.ok(gradeAnswer(matching, { matches: { 0: key["แม่แบบ"] } }).error);
  assert.equal(creditOf({ submittedAnswer: three.submittedAnswer, submissionResult: { isPassed: false } }), 0.5);
});

test("Fill in the blank: trims spaces, ignores case, accepts every listed answer", () => {
  for (const a of ["Class", "  class ", "CLASS", "คลาส"]) assert.equal(gradeAnswer(fill, { answerText: a }).isCorrect, true, a);
  assert.equal(gradeAnswer(fill, { answerText: "Clas" }).isCorrect, false);
  const strict = { ...fill, correctAnswer: { answers: ["Class"], case_sensitive: true } };
  assert.equal(gradeAnswer(strict, { answerText: "class" }).isCorrect, false);
  assert.ok(gradeAnswer(fill, { answerText: "   " }).error);
});

test("Admin payload validation for matching and fill in the blank", () => {
  assert.ok(parseTypedAnswer("MATCHING", { pairs: [{ left: "a", right: "x" }] }).error);
  assert.ok(parseTypedAnswer("MATCHING", { pairs: [{ left: "a", right: "x" }, { left: "b", right: "x" }] }).error);
  assert.ok(parseTypedAnswer("FILL_IN_BLANK", { accepted_answers: [" "] }).error);
  const ok = parseTypedAnswer("FILL_IN_BLANK", { accepted_answers: ["Class", " Class "], case_sensitive: true });
  assert.deepEqual(ok.correctAnswer, { answers: ["Class"], case_sensitive: true });
});
