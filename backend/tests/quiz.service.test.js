const test = require("node:test");
const assert = require("node:assert/strict");
const {
  resolveCorrectKey,
  formatOptions,
  isValidOptionKey,
  pickBalancedByTag,
  QUESTIONS_PER_ROUND,
  EXERCISE_HINT_LIMIT,
} = require("../src/services/quiz.service");

const q = (correctAnswer, choices = ["public", "private", "protected", "static"]) => ({
  questionData: { choices },
  correctAnswer,
});

test("resolveCorrectKey: choice text (imported {answer: text} shape)", () => {
  assert.equal(resolveCorrectKey(q({ answer: "private" })), "B");
  assert.equal(resolveCorrectKey(q({ answer: "static" })), "D");
  assert.equal(resolveCorrectKey(q("protected")), "C");
});

test("resolveCorrectKey: letter, any case", () => {
  assert.equal(resolveCorrectKey(q({ answer: "A" })), "A");
  assert.equal(resolveCorrectKey(q({ answer: "c" })), "C");
  assert.equal(resolveCorrectKey(q("D")), "D");
});

test("resolveCorrectKey: 0-based index as number or string", () => {
  assert.equal(resolveCorrectKey(q({ answer: 0 })), "A");
  assert.equal(resolveCorrectKey(q({ answer: "3" })), "D");
  assert.equal(resolveCorrectKey(q(1)), "B");
});

test("resolveCorrectKey: choice text beats letter/index when a choice equals them", () => {
  assert.equal(resolveCorrectKey(q({ answer: "A" }, ["B", "A", "C"])), "B");
  assert.equal(resolveCorrectKey(q({ answer: "1" }, ["0", "2", "1"])), "C");
});

test("resolveCorrectKey: loose text match ignores case and extra spaces", () => {
  assert.equal(resolveCorrectKey(q({ answer: "  Getter   method " }, ["Constructor", "Getter Method"])), "B");
});

test("resolveCorrectKey: unresolvable answers return null", () => {
  assert.equal(resolveCorrectKey(q({ answer: "final" })), null);
  assert.equal(resolveCorrectKey(q({ answer: "E" })), null);
  assert.equal(resolveCorrectKey(q({ answer: 9 })), null);
  assert.equal(resolveCorrectKey(q(null)), null);
  assert.equal(resolveCorrectKey({ questionData: null, correctAnswer: { answer: "A" } }), null);
});

test("formatOptions and isValidOptionKey follow the choices", () => {
  const question = q({ answer: "private" }, ["x", "y"]);
  assert.deepEqual(formatOptions(question), [
    { option_key: "A", option_text: "x" },
    { option_key: "B", option_text: "y" },
  ]);
  assert.equal(isValidOptionKey(question, "b"), true);
  assert.equal(isValidOptionKey(question, "C"), false);
  assert.equal(isValidOptionKey(question, 1), false);
});

// n questions of one tag, ids start at `from`
const tagPool = (tagId, from, n) => Array.from({ length: n }, (_, i) => ({ questionId: from + i, tagId }));
const countIn = (ids, from, n) => ids.filter((id) => id >= from && id < from + n).length;

test("round rules: 40 / 10 / 20 / 40 questions and 3 AI hints per Exercise", () => {
  assert.deepEqual(QUESTIONS_PER_ROUND, { PRETEST: 40, EXERCISE: 10, POSTTEST: 20, FINAL: 40 });
  assert.equal(EXERCISE_HINT_LIMIT, 3);
});

test("pickBalancedByTag: spreads the round evenly over the tags, no repeats", () => {
  const ids = pickBalancedByTag([...tagPool(1, 100, 40), ...tagPool(2, 200, 20), ...tagPool(3, 300, 20)], 20);
  assert.equal(new Set(ids).size, 20);
  for (const from of [100, 200, 300]) assert.ok([6, 7].includes(countIn(ids, from, 40)));
});

test("pickBalancedByTag: a short tag is fully used and topped up from the others", () => {
  const ids = pickBalancedByTag([...tagPool(1, 100, 30), ...tagPool(2, 200, 3)], 20);
  assert.equal(ids.length, 20);
  assert.equal(countIn(ids, 200, 3), 3);
});

test("pickBalancedByTag: unseen questions first, seen ones only when needed", () => {
  const seen = new Set([100, 101, 102]);
  const pool = tagPool(1, 100, 6);
  assert.deepEqual(pickBalancedByTag(pool, 3, seen).sort(), [103, 104, 105]);
  assert.equal(pickBalancedByTag(pool, 20, seen).length, 6);
});
