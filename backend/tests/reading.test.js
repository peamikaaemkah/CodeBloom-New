const test = require("node:test");
const assert = require("node:assert/strict");
const { summarizeReading, exerciseUnlocked } = require("../src/services/reading.service");

test("Reading: Exercise stays locked until every sub-topic is read", () => {
  const some = summarizeReading([1, 2, 3], new Set([1, 3]), false);
  assert.deepEqual(some, { total: 3, read: 2, percent: 67, allRead: false });
  assert.equal(exerciseUnlocked(true, some), false);

  const all = summarizeReading([1, 2, 3], new Set([1, 2, 3, 99]), false);
  assert.deepEqual(all, { total: 3, read: 3, percent: 100, allRead: true });
  assert.equal(exerciseUnlocked(true, all), true);
});

test("Reading: a locked chapter never opens its Exercise", () => {
  assert.equal(exerciseUnlocked(false, summarizeReading([1], new Set([1]), false)), false);
});

test("Reading: a passed chapter counts as fully read", () => {
  const r = summarizeReading([1, 2], new Set(), true);
  assert.deepEqual(r, { total: 2, read: 2, percent: 100, allRead: true });
});

test("Reading: a chapter with no sub-topics has nothing to read", () => {
  const r = summarizeReading([], new Set(), false);
  assert.equal(r.allRead, true);
  assert.equal(r.percent, 0);
  assert.equal(exerciseUnlocked(true, r), true);
});
