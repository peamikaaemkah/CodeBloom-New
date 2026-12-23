const express = require("express");
const { prisma } = require("../db");
const { authenticateToken } = require("../middleware/auth.middleware");
const { ensureInitialLearnerState, buildReviewRecommendations } = require("../services/adaptive.service");
const { QUIZ_TYPES, canonicalTypeName } = require("../services/quiz.service");
const { unpackContent } = require("../services/content.service");
const {
  summarizeReading,
  exerciseUnlocked,
  readSubLessonIds,
  lessonReadingState,
  syncProgressPercent,
} = require("../services/reading.service");

const router = express.Router();
router.use(authenticateToken);

const ADMIN_ROLE = "ADMIN";

/* ---------------------------------------------------------------- helpers */

function isAdmin(req) {
  return req.user.role === ADMIN_ROLE;
}

// Learner rows are created lazily; admins don't get progress rows
async function ensureLearnerRows(req) {
  if (!isAdmin(req)) await ensureInitialLearnerState(req.user.id);
}

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function lessonStatus(progress) {
  if (!progress) return "LOCKED";
  if (progress.isPassed) return "COMPLETED";
  if (progress.isUnlocked) return progress.progressPercent > 0 ? "IN_PROGRESS" : "UNLOCKED";
  return "LOCKED";
}

function tagNames(lesson) {
  return lesson.lessonTags.map((lt) => lt.knowledgeTag.tagName);
}

function lessonDescription(lesson) {
  if (lesson.description) return lesson.description;
  const names = tagNames(lesson);
  return names.length ? `ครอบคลุม ${names.length} หัวข้อ: ${names.join(", ")}` : "";
}

// Sub-lessons imported as rich HTML (chapters 1-2) start with this marker; count/summarize their text only.
function plainText(text) {
  const raw = text || "";
  if (!raw.startsWith("<!--cbl-->")) return raw;
  return raw
    .replace(/<(style|script|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}

function estimateDuration(text) {
  // ~400 characters per minute of reading, at least 5 minutes
  const minutes = Math.max(5, Math.ceil(plainText(text).length / 400));
  return `${minutes} นาที`;
}

function summarize(text, max = 140) {
  const clean = plainText(text).replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

// Sub-lesson cards for lesson list / learning path. Reading is tracked per sub-topic
// (sub_lesson_progress); a chapter already passed counts as read.
function toSubLessonCards(lesson, readIds, passed) {
  return lesson.subLessons.map((s) => ({
    id: s.subLessonId,
    order_index: s.orderIndex,
    title: s.subLessonName,
    type: "บทเรียน",
    duration: estimateDuration(s.contentBody),
    summary: summarize(unpackContent(s.contentBody).body),
    completed: passed || readIds.has(s.subLessonId),
  }));
}

function readingOf(item, readIds) {
  return summarizeReading(
    item.lesson.subLessons.map((s) => s.subLessonId),
    readIds,
    item.status === "COMPLETED"
  );
}

const lessonInclude = {
  subLessons: { orderBy: { orderIndex: "asc" } },
  lessonTags: { include: { knowledgeTag: true } },
};

async function loadLessonsWithProgress(userId) {
  const [lessons, progressList, readIds] = await Promise.all([
    prisma.lesson.findMany({ orderBy: { orderIndex: "asc" }, include: lessonInclude }),
    prisma.learningProgress.findMany({ where: { userId } }),
    readSubLessonIds(userId),
  ]);
  const progressByLesson = new Map(progressList.map((p) => [p.lessonId, p]));
  return lessons.map((lesson) => {
    const progress = progressByLesson.get(lesson.lessonId) || null;
    const item = { lesson, progress, status: lessonStatus(progress), readIds };
    item.reading = readingOf(item, readIds);
    return item;
  });
}

// Knowledge per tag from UserMastery (null level = no attempts yet)
async function loadKnowledge(userId) {
  const [tags, masteries] = await Promise.all([
    prisma.knowledgeTag.findMany({
      orderBy: { tagId: "asc" },
      include: { lessonTags: { include: { lesson: true } } },
    }),
    prisma.userMastery.findMany({ where: { userId } }),
  ]);
  const masteryByTag = new Map(masteries.map((m) => [m.tagId, m]));

  const knowledge = tags.map((tag) => {
    const lesson = tag.lessonTags[0]?.lesson || null;
    const m = masteryByTag.get(tag.tagId);
    const total = m ? m.correctCount + m.wrongCount : 0;
    const level = m && total > 0 ? round2(m.masteryScore) : null;
    return {
      knowledge_tag_id: tag.tagId,
      tag_name: tag.tagName,
      description: lesson ? lesson.lessonName : "",
      lesson_id: lesson?.lessonId ?? null,
      knowledge_level: level,
      correct_attempts: m ? Math.round(m.correctCount * 100) / 100 : 0,
      total_attempts: Math.round(total * 100) / 100,
      status:
        level === null ? "ยังไม่มีข้อมูล" : level >= 50 ? "ผ่านเกณฑ์" : "ควรทบทวน",
    };
  });

  const lessonTopics = tags
    .filter((tag) => tag.lessonTags[0])
    .map((tag) => ({
      knowledge_tag_id: tag.tagId,
      lesson_id: tag.lessonTags[0].lessonId,
      lesson: { title: tag.lessonTags[0].lesson.lessonName },
    }));

  const recommendations = buildReviewRecommendations(
    knowledge.filter((k) => k.knowledge_level !== null),
    lessonTopics
  );

  return {
    knowledge,
    recommendations,
    weakTopics: knowledge.filter((k) => k.knowledge_level !== null && k.knowledge_level < 50),
    masteredTopics: knowledge.filter((k) => k.knowledge_level !== null && k.knowledge_level >= 50),
  };
}

// Canonical type name (PRETEST / EXERCISE / POSTTEST / FINAL)
function quizTypeName(result) {
  return canonicalTypeName(result.quiz?.quizType?.typeName);
}

async function loadCompletedResults(userId) {
  return prisma.result.findMany({
    where: { userId, status: "COMPLETED" },
    orderBy: { testDate: "desc" },
    include: {
      quiz: { include: { quizType: true, lesson: true } },
      _count: { select: { questions: true } },
    },
  });
}

/* ---------------------------------------------------------------- routes */

// UC-04: Learner Dashboard
router.get("/dashboard", async (req, res, next) => {
  try {
    const userId = req.user.id;
    await ensureLearnerRows(req);

    const [items, knowledgeData, learningPath, results] = await Promise.all([
      loadLessonsWithProgress(userId),
      loadKnowledge(userId),
      prisma.learningPath.findUnique({ where: { userId } }),
      loadCompletedResults(userId),
    ]);

    const completedCount = items.filter((i) => i.status === "COMPLETED").length;
    const unlockedCount = items.filter((i) => i.status === "UNLOCKED" || i.status === "IN_PROGRESS").length;
    const lockedCount = items.filter((i) => i.status === "LOCKED").length;
    const overallProgressPercent = items.length ? Math.round((completedCount / items.length) * 100) : 0;

    const latestPretest = results.find((r) => quizTypeName(r) === "PRETEST") || null;
    let pretestScore = null;
    if (latestPretest) {
      const correctAnswers = await prisma.submission.count({
        where: { resultId: latestPretest.resultId, submissionResult: { isPassed: true } },
      });
      pretestScore = {
        result_id: latestPretest.resultId,
        score_percentage: round2(latestPretest.score),
        correct_answers: correctAnswers,
        total_questions: latestPretest._count.questions,
        is_passed: latestPretest.isPassed,
        test_date: latestPretest.testDate,
      };
    }

    const latestFinal = results.find((r) => quizTypeName(r) === "FINAL") || null;
    const finalScore = latestFinal
      ? {
          result_id: latestFinal.resultId,
          score_percentage: round2(latestFinal.score),
          total_questions: latestFinal._count.questions,
          test_date: latestFinal.testDate,
        }
      : null;
    const finalUnlocked = items.length > 0 && completedCount === items.length;

    const hasPretest = !!learningPath || !!latestPretest;
    const hasData =
      hasPretest || results.length > 0 || knowledgeData.knowledge.some((k) => k.knowledge_level !== null);

    res.json({
      success: true,
      hasData,
      hasPretest,
      summary: {
        totalLessons: items.length,
        completedCount,
        unlockedCount,
        lockedCount,
        overallProgressPercent,
      },
      scores: { pretest: pretestScore, final: finalScore },
      finalTest: { unlocked: finalUnlocked, done: !!latestFinal },
      knowledge: {
        all: knowledgeData.knowledge,
        weakTopics: knowledgeData.weakTopics,
        masteredTopics: knowledgeData.masteredTopics,
      },
      reviewRecommendations: knowledgeData.recommendations,
      learningPath: {
        has_pretest: !!learningPath,
        summary_note:
          learningPath?.summaryNote ||
          "เริ่มต้นทำแบบทดสอบก่อนเรียน (Pre-test) เพื่อให้ระบบจัดเส้นทางการเรียนรู้ที่เหมาะกับคุณ",
        recommend_bank: learningPath?.recommendBank ?? false,
        starting_lesson_id: learningPath?.startingLessonId ?? null,
        items: items.map((i) => ({
          lesson_id: i.lesson.lessonId,
          order_index: i.lesson.orderIndex,
          status: i.status,
          reason: i.progress?.reason || null,
          lesson: { id: i.lesson.lessonId, title: i.lesson.lessonName },
        })),
      },
      recentActivities: results.slice(0, 10).map((r) => ({
        result_id: r.resultId,
        quiz_type: quizTypeName(r),
        quiz_name: r.quiz?.quizName || null,
        lesson_id: r.quiz?.lessonId ?? null,
        lesson_title: r.quiz?.lesson?.lessonName || null,
        score: round2(r.score),
        is_passed: r.isPassed,
        created_at: r.testDate,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// UC-18: Learning path
router.get("/learning-path", async (req, res, next) => {
  try {
    const userId = req.user.id;
    await ensureLearnerRows(req);

    const learningPath = await prisma.learningPath.findUnique({ where: { userId } });
    if (!learningPath) {
      // No pre-test yet: the UI shows the "do the pre-test" prompt
      return res.json({ success: true, has_pretest: false, learningPath: null });
    }

    const [items, exerciseResults] = await Promise.all([
      loadLessonsWithProgress(userId),
      prisma.result.findMany({
        where: {
          userId,
          status: "COMPLETED",
          quiz: { lessonId: { not: null }, quizType: { typeName: { in: QUIZ_TYPES.EXERCISE } } },
        },
        select: { quiz: { select: { lessonId: true } } },
      }),
    ]);
    const exerciseDoneLessons = new Set(exerciseResults.map((r) => r.quiz.lessonId));

    const completedCount = items.filter((i) => i.status === "COMPLETED").length;
    const current = items.find((i) => i.status === "UNLOCKED" || i.status === "IN_PROGRESS") || items[items.length - 1];

    res.json({
      success: true,
      has_pretest: true,
      learningPath: {
        overall_percent: items.length ? Math.round((completedCount / items.length) * 100) : 0,
        current_chapter_no: current ? current.lesson.orderIndex : 1,
        total_chapters: items.length,
        starting_lesson_id: learningPath.startingLessonId,
        summary_note: learningPath.summaryNote,
        recommend_bank: learningPath.recommendBank,
        items: items.map((i) => {
          const passed = i.status === "COMPLETED";
          const unlocked = i.status !== "LOCKED";
          const readingDone = i.reading.allRead;
          const exerciseDone = passed || exerciseDoneLessons.has(i.lesson.lessonId);
          const isStart = learningPath.startingLessonId === i.lesson.lessonId && unlocked && !passed;
          return {
            lesson_id: i.lesson.lessonId,
            order_index: i.lesson.orderIndex,
            subtitle: tagNames(i.lesson).join(", "),
            status: isStart ? "CURRENT_START" : i.status,
            reason: i.progress?.reason || null,
            progress_percent: i.reading.percent,
            reading_done: readingDone,
            read_count: i.reading.read,
            total_sub_lessons: i.reading.total,
            // The Exercise opens once every sub-topic of the chapter has been read
            exercise_unlocked: exerciseUnlocked(unlocked, i.reading),
            exercise_done: exerciseDone,
            posttest_unlocked: unlocked, // the chapter Quiz needs no reading or Exercise first
            posttest_passed: passed,
            sub_lessons: toSubLessonCards(i.lesson, i.readIds, passed),
            lesson: { id: i.lesson.lessonId, title: i.lesson.lessonName },
          };
        }),
      },
    });
  } catch (err) {
    next(err);
  }
});

// UC-05: Lesson list

router.get("/lessons", async (req, res, next) => {
  try {
    await ensureLearnerRows(req);
    const items = await loadLessonsWithProgress(req.user.id);

    const lessons = items.map((i) => {
      const status = isAdmin(req) && i.status === "LOCKED" ? "UNLOCKED" : i.status;
      return {
        id: i.lesson.lessonId,
        order_index: i.lesson.orderIndex,
        title: i.lesson.lessonName,
        subtitle: tagNames(i.lesson).join(", "),
        description: lessonDescription(i.lesson),
        status,
        reason: i.progress?.reason || null,
        progress_percent: i.reading.percent,
        read_count: i.reading.read,
        total_sub_lessons: i.reading.total,
        exercise_unlocked: exerciseUnlocked(status !== "LOCKED", i.reading),
        topics: i.lesson.lessonTags.map((lt) => ({ id: lt.knowledgeTag.tagId, tag_name: lt.knowledgeTag.tagName })),
        sub_lessons: toSubLessonCards(i.lesson, i.readIds, i.status === "COMPLETED"),
      };
    });

    res.json({ success: true, lessons });
  } catch (err) {
    next(err);
  }
});

// UC-06: Lesson detail (locked lessons are blocked for learners)
router.get("/lessons/:id", async (req, res, next) => {
  const lessonId = parseId(req.params.id);
  if (!lessonId) return res.status(400).json({ success: false, error: "รหัสบทเรียนไม่ถูกต้อง" });

  try {
    await ensureLearnerRows(req);
    const userId = req.user.id;

    const [lesson, progress] = await Promise.all([
      prisma.lesson.findUnique({ where: { lessonId }, include: lessonInclude }),
      prisma.learningProgress.findUnique({ where: { userId_lessonId: { userId, lessonId } } }),
    ]);

    if (!lesson) return res.status(404).json({ success: false, error: "ไม่พบบทเรียน" });
    if (!isAdmin(req) && !progress?.isUnlocked) {
      return res.status(403).json({
        success: false,
        error: progress?.reason || "บทเรียนนี้ยังถูกล็อกอยู่ กรุณาเรียนบทก่อนหน้าให้ผ่านเกณฑ์ก่อน",
      });
    }

    const reading = await lessonReadingState(userId, lessonId, progress);

    res.json({
      success: true,
      lesson: {
        id: lesson.lessonId,
        order_index: lesson.orderIndex,
        title: lesson.lessonName,
        description: lessonDescription(lesson),
        topics: lesson.lessonTags.map((lt) => ({
          knowledge_tag: { id: lt.knowledgeTag.tagId, tag_name: lt.knowledgeTag.tagName },
        })),
        contents: lesson.subLessons.map((s) => {
          const { body, code_snippet } = unpackContent(s.contentBody);
          return {
            id: s.subLessonId,
            order_index: s.orderIndex,
            title: s.subLessonName,
            body,
            code_snippet,
            duration: estimateDuration(s.contentBody),
            is_read: !!progress?.isPassed || reading.readIds.has(s.subLessonId),
          };
        }),
      },
      progress: toProgressJson(progress, reading, isAdmin(req)),
    });
  } catch (err) {
    next(err);
  }
});

function toProgressJson(progress, reading, admin = false) {
  return {
    reading_percent: reading.percent,
    read_count: reading.read,
    total_sub_lessons: reading.total,
    all_read: reading.allRead,
    is_unlocked: progress?.isUnlocked ?? false,
    is_passed: progress?.isPassed ?? false,
    exercise_unlocked: admin || exerciseUnlocked(progress?.isUnlocked, reading),
    reason: progress?.reason ?? null,
    last_access: progress?.lastAccess ?? null,
  };
}

// UC-06: Mark one sub-topic as read (the chapter must be unlocked for this learner)
router.post("/lessons/:id/sub-lessons/:subLessonId/read", async (req, res, next) => {
  const lessonId = parseId(req.params.id);
  const subLessonId = parseId(req.params.subLessonId);
  if (!lessonId) return res.status(400).json({ success: false, error: "รหัสบทเรียนไม่ถูกต้อง" });
  if (!subLessonId) return res.status(400).json({ success: false, error: "รหัสหัวข้อย่อยไม่ถูกต้อง" });
  if (isAdmin(req)) return res.status(403).json({ success: false, error: "บันทึกการอ่านได้เฉพาะผู้เรียน" });

  try {
    await ensureLearnerRows(req);
    const userId = req.user.id;

    const sub = await prisma.subLesson.findUnique({ where: { subLessonId } });
    if (!sub || sub.lessonId !== lessonId) {
      return res.status(404).json({ success: false, error: "ไม่พบหัวข้อย่อยในบทเรียนนี้" });
    }
    const progress = await prisma.learningProgress.findUnique({
      where: { userId_lessonId: { userId, lessonId } },
    });
    if (!progress?.isUnlocked) {
      return res.status(403).json({ success: false, error: progress?.reason || "บทเรียนนี้ยังถูกล็อกอยู่" });
    }

    const now = new Date();
    const synced = await prisma.$transaction(async (tx) => {
      const prev = await tx.subLessonProgress.findUnique({
        where: { userId_subLessonId: { userId, subLessonId } },
      });
      await tx.subLessonProgress.upsert({
        where: { userId_subLessonId: { userId, subLessonId } },
        update: prev?.isRead ? {} : { isRead: true, readAt: now },
        create: { userId, subLessonId, isRead: true, readAt: now },
      });
      await tx.learningProgress.update({ where: { progressId: progress.progressId }, data: { lastAccess: now } });
      return syncProgressPercent(userId, lessonId, tx);
    });

    res.json({
      success: true,
      sub_lesson_id: subLessonId,
      is_read: true,
      read_sub_lesson_ids: [...synced.reading.readIds],
      progress: toProgressJson(synced.progress, synced.reading),
    });
  } catch (err) {
    next(err);
  }
});

// UC-15/16: Knowledge level per topic + review recommendations
router.get("/knowledge", async (req, res, next) => {
  try {
    const { knowledge, recommendations } = await loadKnowledge(req.user.id);
    res.json({ success: true, knowledge, recommendations });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
