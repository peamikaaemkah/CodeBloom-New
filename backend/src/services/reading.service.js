const { prisma } = require("../db");

// Reading is tracked per sub-topic (sub_lesson_progress). The chapter Exercise opens only when
// every sub-topic of the chapter has been read. A chapter already passed (Pre-test >= 80% or
// chapter Quiz) counts as read. A chapter with no sub-topics yet has nothing to read.
const EXERCISE_LOCKED_MSG = "กรุณาอ่านเนื้อหาให้ครบทุกหัวข้อย่อยก่อนทำแบบฝึกหัด";

/** Pure: reading summary of one chapter. subLessonIds = ids of its sub-topics. */
function summarizeReading(subLessonIds, readIds, passed) {
  const total = subLessonIds.length;
  const read = passed ? total : subLessonIds.filter((id) => readIds.has(id)).length;
  return {
    total,
    read,
    percent: total ? Math.round((read / total) * 100) : passed ? 100 : 0,
    allRead: read === total,
  };
}

/** Pure: may the learner start the chapter Exercise? */
function exerciseUnlocked(chapterUnlocked, reading) {
  return !!chapterUnlocked && reading.allRead;
}

/** Ids of the sub-topics this learner has read (optionally only within some sub-topics). */
async function readSubLessonIds(userId, subLessonIds = null, db = prisma) {
  const rows = await db.subLessonProgress.findMany({
    where: { userId, isRead: true, ...(subLessonIds ? { subLessonId: { in: subLessonIds } } : {}) },
    select: { subLessonId: true },
  });
  return new Set(rows.map((r) => r.subLessonId));
}

/** Reading summary of a chapter for a learner, straight from the database. */
async function lessonReadingState(userId, lessonId, progress, db = prisma) {
  const subs = await db.subLesson.findMany({ where: { lessonId }, select: { subLessonId: true } });
  const ids = subs.map((s) => s.subLessonId);
  const readIds = await readSubLessonIds(userId, ids, db);
  return { ...summarizeReading(ids, readIds, !!progress?.isPassed), readIds };
}

/** Keeps learning_progress.progress_percent equal to read sub-topics / total * 100. */
async function syncProgressPercent(userId, lessonId, db = prisma) {
  const progress = await db.learningProgress.findUnique({ where: { userId_lessonId: { userId, lessonId } } });
  if (!progress) return null;
  const reading = await lessonReadingState(userId, lessonId, progress, db);
  if (progress.progressPercent === reading.percent) return { progress, reading };
  const updated = await db.learningProgress.update({
    where: { progressId: progress.progressId },
    data: { progressPercent: reading.percent },
  });
  return { progress: updated, reading };
}

module.exports = {
  EXERCISE_LOCKED_MSG,
  summarizeReading,
  exerciseUnlocked,
  readSubLessonIds,
  lessonReadingState,
  syncProgressPercent,
};
