// Admin: manage learner accounts (create, edit, suspend, reset password, soft delete, restore)
// and view one learner's results. Mounted under /api/admin/students.
const express = require("express");
const bcrypt = require("bcryptjs");
const { prisma } = require("../db");
const { authenticateToken, requireRole } = require("../middleware/auth.middleware");
const { ensureInitialLearnerState } = require("../services/adaptive.service");
const { canonicalTypeName, round2 } = require("../services/quiz.service");
const { creditOf } = require("../services/question-types.service");

const router = express.Router();
router.use(authenticateToken, requireRole("ADMIN"));

const STUDENT_ROLE = "STUDENT";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-z0-9._-]{3,100}$/;
const PLACEHOLDER_EMAIL_DOMAIN = "@codebloom.local";

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const str = (v) => (typeof v === "string" ? v.trim() : "");
function requireId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "รหัสผู้เรียนไม่ถูกต้อง");
  return id;
}
function handle(fn) {
  return async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof HttpError) return res.status(err.status).json({ success: false, error: err.message });
      if (err.code === "P2002") return res.status(409).json({ success: false, error: "ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้งานในระบบแล้ว" });
      next(err);
    }
  };
}

// The user table has one name column: "first last". The form edits the two parts.
function splitName(name) {
  const s = String(name || "").trim();
  const i = s.indexOf(" ");
  return i < 0 ? { firstName: s, lastName: "" } : { firstName: s.slice(0, i), lastName: s.slice(i + 1).trim() };
}
function joinName(body) {
  const first = str(body.firstName ?? body.first_name);
  const last = str(body.lastName ?? body.last_name);
  return `${first} ${last}`.trim();
}
function validatePassword(pw) {
  if (typeof pw !== "string" || pw.length < 8) throw new HttpError(400, "รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร");
  if (pw.length > 100) throw new HttpError(400, "รหัสผ่านยาวได้ไม่เกิน 100 ตัวอักษร");
}
function statusOf(u) {
  if (u.deletedAt) return "DELETED";
  return u.isActive ? "ACTIVE" : "SUSPENDED";
}

async function loadStudent(id, { allowDeleted = false } = {}) {
  const user = await prisma.user.findUnique({ where: { userId: id }, include: { role: true } });
  if (!user || user.role.roleName !== STUDENT_ROLE) throw new HttpError(404, "ไม่พบผู้เรียน");
  if (user.deletedAt && !allowDeleted) throw new HttpError(404, "ผู้เรียนนี้ถูกลบแล้ว");
  return user;
}

// Latest completed Pre-test score (results need quiz.quizType; null when not taken)
function pretestScoreOf(results) {
  const pre = (results || [])
    .filter((r) => r.quiz?.quizType && canonicalTypeName(r.quiz.quizType.typeName) === "PRETEST")
    .sort((a, b) => (b.testDate || 0) - (a.testDate || 0))[0];
  return pre ? round2(pre.score ?? 0) : null;
}

function toRow(u, totalLessons) {
  const passed = u.learningProgress?.filter((p) => p.isPassed).length ?? 0;
  const lastActivity = (u.results || []).reduce((m, r) => (r.testDate && (!m || r.testDate > m) ? r.testDate : m), null);
  const { firstName, lastName } = splitName(u.name);
  return {
    id: u.userId,
    name: u.name || u.username,
    first_name: firstName,
    last_name: lastName,
    username: u.username,
    email: u.email,
    has_real_email: !u.email.endsWith(PLACEHOLDER_EMAIL_DOMAIN),
    status: statusOf(u),
    is_active: u.isActive,
    deleted_at: u.deletedAt,
    created_at: u.createdAt,
    has_pretest: !!u.learningPath,
    passed_lessons: passed,
    progress_pct: totalLessons ? Math.round((passed / totalLessons) * 100) : 0,
    attempts: u.results?.length ?? 0,
    pretest_score: pretestScoreOf(u.results),
    last_activity: lastActivity,
  };
}

/* ------------------------------------------------------------------ list */

router.get(
  "/",
  handle(async (req, res) => {
    const status = String(req.query.status || "current").toLowerCase();
    const search = str(req.query.search);
    const where = { role: { roleName: STUDENT_ROLE } };
    if (status === "current") where.deletedAt = null;
    else if (status === "active") Object.assign(where, { deletedAt: null, isActive: true });
    else if (status === "suspended") Object.assign(where, { deletedAt: null, isActive: false });
    else if (status === "deleted") where.deletedAt = { not: null };
    else if (status !== "all") throw new HttpError(400, "สถานะไม่ถูกต้อง");
    if (search) {
      where.OR = ["name", "username", "email"].map((f) => ({ [f]: { contains: search, mode: "insensitive" } }));
    }

    const [students, totalLessons, counts] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { userId: "asc" },
        include: {
          learningPath: { select: { pathId: true } },
          learningProgress: { select: { isPassed: true } },
          results: {
            where: { status: "COMPLETED" },
            orderBy: { testDate: "desc" },
            select: { testDate: true, score: true, quiz: { select: { quizType: { select: { typeName: true } } } } },
          },
        },
      }),
      prisma.lesson.count(),
      prisma.user.groupBy({
        by: ["isActive"],
        where: { role: { roleName: STUDENT_ROLE }, deletedAt: null },
        _count: { _all: true },
      }),
    ]);
    const deleted = await prisma.user.count({ where: { role: { roleName: STUDENT_ROLE }, deletedAt: { not: null } } });
    const active = counts.find((c) => c.isActive)?._count._all || 0;
    const suspended = counts.find((c) => !c.isActive)?._count._all || 0;

    res.json({
      success: true,
      students: students.map((u) => toRow(u, totalLessons)),
      counts: { active, suspended, deleted, current: active + suspended },
    });
  })
);

/* ---------------------------------------------------------------- detail */

router.get(
  "/:id",
  handle(async (req, res) => {
    const id = requireId(req.params.id);
    const user = await loadStudent(id, { allowDeleted: true });

    const [lessons, progress, results, masteries, tags] = await Promise.all([
      prisma.lesson.findMany({ orderBy: { orderIndex: "asc" }, include: { lessonTags: { select: { tagId: true } } } }),
      prisma.learningProgress.findMany({ where: { userId: id } }),
      prisma.result.findMany({
        where: { userId: id, status: "COMPLETED" },
        orderBy: { testDate: "asc" },
        include: { quiz: { include: { quizType: true } } },
      }),
      prisma.userMastery.findMany({ where: { userId: id } }),
      prisma.knowledgeTag.findMany({ orderBy: { tagId: "asc" }, include: { lessonTags: true } }),
    ]);
    const typeOf = (r) => canonicalTypeName(r.quiz?.quizType?.typeName);
    const lessonOfTag = new Map(tags.map((t) => [t.tagId, t.lessonTags[0]?.lessonId ?? null]));

    // Per-chapter breakdown of a whole-course test (Pre-test / course Post-test)
    async function courseTest(type) {
      const list = results.filter((r) => typeOf(r) === type);
      const r = list[list.length - 1];
      if (!r) return null;
      const subs = await prisma.submission.findMany({
        where: { resultId: r.resultId },
        include: { submissionResult: true, question: { select: { tagId: true } } },
      });
      const rq = await prisma.resultQuestion.findMany({ where: { resultId: r.resultId }, include: { question: { select: { tagId: true } } } });
      const creditById = new Map(subs.map((s) => [s.questionId, creditOf(s)]));
      const byLesson = new Map();
      for (const row of rq) {
        const lessonId = lessonOfTag.get(row.question.tagId);
        const agg = byLesson.get(lessonId) || { correct: 0, total: 0 };
        agg.total++;
        agg.correct += creditById.get(row.questionId) || 0;
        byLesson.set(lessonId, agg);
      }
      return {
        score: round2(r.score ?? 0),
        date: r.testDate,
        chapters: lessons.map((l) => {
          const agg = byLesson.get(l.lessonId) || { correct: 0, total: 0 };
          return {
            lesson_id: l.lessonId,
            order_index: l.orderIndex,
            correct: round2(agg.correct),
            total: agg.total,
            percentage: agg.total ? round2((agg.correct / agg.total) * 100) : null,
          };
        }),
      };
    }

    const [pretest, finalTest] = await Promise.all([courseTest("PRETEST"), courseTest("FINAL")]);
    const mastery = new Map(masteries.map((m) => [m.tagId, m]));

    const lessonRows = lessons.map((l) => {
      const p = progress.find((x) => x.lessonId === l.lessonId);
      const quizzes = results.filter((r) => typeOf(r) === "POSTTEST" && r.quiz?.lessonId === l.lessonId);
      const exercises = results.filter((r) => typeOf(r) === "EXERCISE" && r.quiz?.lessonId === l.lessonId);
      const scores = quizzes.map((r) => round2(r.score ?? 0));
      const lessonTagIds = l.lessonTags.map((t) => t.tagId);
      return {
        lesson_id: l.lessonId,
        order_index: l.orderIndex,
        title: l.lessonName,
        status: p?.isPassed ? "PASSED" : p?.isUnlocked ? "LEARNING" : "LOCKED",
        reason: p?.reason || null,
        reading_percent: p?.progressPercent ?? 0,
        exercise_rounds: exercises.length,
        quiz_attempts: quizzes.length,
        quiz_best: scores.length ? Math.max(...scores) : null,
        quiz_last: scores.length ? scores[scores.length - 1] : null,
        topics: tags
          .filter((t) => lessonTagIds.includes(t.tagId))
          .map((t) => {
            const m = mastery.get(t.tagId);
            const attempts = m ? m.correctCount + m.wrongCount : 0;
            return {
              tag_id: t.tagId,
              tag_name: t.tagName,
              attempts: round2(attempts),
              knowledge_level: attempts ? round2((m.correctCount / attempts) * 100) : null,
            };
          }),
      };
    });

    res.json({
      success: true,
      student: toRow({ ...user, results, learningProgress: progress, learningPath: pretest ? {} : null }, lessons.length),
      pretest,
      final_test: finalTest,
      gain: pretest && finalTest ? round2(finalTest.score - pretest.score) : null,
      lessons: lessonRows,
    });
  })
);

/* ---------------------------------------------------------------- create */

router.post(
  "/",
  handle(async (req, res) => {
    const body = req.body || {};
    const name = joinName(body);
    const username = str(body.username).toLowerCase();
    const email = str(body.email).toLowerCase();
    if (!str(body.firstName ?? body.first_name) || !username || !email) {
      throw new HttpError(400, "กรุณากรอกชื่อ ชื่อผู้ใช้ และอีเมลให้ครบ");
    }
    if (name.length > 100) throw new HttpError(400, "ชื่อและนามสกุลรวมกันต้องยาวไม่เกิน 100 ตัวอักษร");
    if (!USERNAME_REGEX.test(username)) {
      throw new HttpError(400, "ชื่อผู้ใช้ต้องยาว 3 ตัวอักษรขึ้นไป และใช้ได้เฉพาะ a-z, 0-9, จุด, ขีดล่าง หรือขีดกลาง");
    }
    if (!EMAIL_REGEX.test(email) || email.length > 100) throw new HttpError(400, "รูปแบบอีเมลไม่ถูกต้อง");
    validatePassword(body.password);

    if (await prisma.user.findUnique({ where: { username } })) throw new HttpError(409, "ชื่อผู้ใช้นี้ถูกใช้งานในระบบแล้ว");
    if (await prisma.user.findUnique({ where: { email } })) throw new HttpError(409, "อีเมลนี้ถูกใช้งานในระบบแล้ว");

    const role = await prisma.role.findUnique({ where: { roleName: STUDENT_ROLE } });
    if (!role) throw new Error("Role STUDENT is missing");
    const user = await prisma.user.create({
      data: { username, email, name, passwordHash: await bcrypt.hash(body.password, 10), roleId: role.roleId },
    });
    await ensureInitialLearnerState(user.userId);
    res.status(201).json({ success: true, message: `เพิ่มผู้เรียน ${name} เรียบร้อยแล้ว`, student: toRow(user, 0) });
  })
);

/* ---------------------------------------------------------------- update */

router.put(
  "/:id",
  handle(async (req, res) => {
    const id = requireId(req.params.id);
    const user = await loadStudent(id);
    const body = req.body || {};
    const data = {};

    if (body.firstName !== undefined || body.lastName !== undefined || body.first_name !== undefined) {
      const name = joinName(body);
      if (!str(body.firstName ?? body.first_name)) throw new HttpError(400, "กรุณากรอกชื่อ");
      if (name.length > 100) throw new HttpError(400, "ชื่อและนามสกุลรวมกันต้องยาวไม่เกิน 100 ตัวอักษร");
      data.name = name;
    }
    if (body.email !== undefined) {
      const email = str(body.email).toLowerCase();
      if (!EMAIL_REGEX.test(email) || email.length > 100) throw new HttpError(400, "รูปแบบอีเมลไม่ถูกต้อง");
      if (email !== user.email) {
        if (await prisma.user.findUnique({ where: { email } })) throw new HttpError(409, "อีเมลนี้ถูกใช้งานในระบบแล้ว");
        data.email = email;
      }
    }
    if (body.isActive !== undefined || body.is_active !== undefined) {
      const v = body.isActive ?? body.is_active;
      if (typeof v !== "boolean") throw new HttpError(400, "สถานะบัญชีไม่ถูกต้อง");
      data.isActive = v;
    }
    let passwordChanged = false;
    if (body.newPassword) {
      validatePassword(body.newPassword);
      data.passwordHash = await bcrypt.hash(body.newPassword, 10);
      passwordChanged = true;
    }
    if (!Object.keys(data).length) throw new HttpError(400, "ไม่มีข้อมูลที่เปลี่ยนแปลง");

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({ where: { userId: id }, data });
      // a new password cancels any reset link that is still open
      if (passwordChanged) {
        await tx.passwordResetToken.updateMany({ where: { userId: id, usedAt: null }, data: { usedAt: new Date() } });
      }
      return u;
    });
    const msg = passwordChanged ? "บันทึกข้อมูลและตั้งรหัสผ่านใหม่เรียบร้อยแล้ว" : "บันทึกข้อมูลผู้เรียนเรียบร้อยแล้ว";
    res.json({ success: true, message: msg, student: toRow(updated, 0) });
  })
);

/* ------------------------------------------------- soft delete / restore */

// Soft delete: the account is hidden and cannot sign in, but results and scores stay for reports.
// The admin must send back the learner's username to confirm, so the wrong row is not deleted.
router.delete(
  "/:id",
  handle(async (req, res) => {
    const id = requireId(req.params.id);
    const user = await loadStudent(id);
    const confirm = str(req.body?.confirmUsername ?? req.query.confirmUsername).toLowerCase();
    if (confirm !== user.username) {
      throw new HttpError(400, "ชื่อผู้ใช้ที่พิมพ์ยืนยันไม่ตรงกับบัญชีที่จะลบ");
    }
    await prisma.$transaction([
      prisma.user.update({ where: { userId: id }, data: { deletedAt: new Date(), isActive: false } }),
      prisma.passwordResetToken.updateMany({ where: { userId: id, usedAt: null }, data: { usedAt: new Date() } }),
    ]);
    res.json({ success: true, message: `ลบบัญชี ${user.username} แล้ว (ผลการเรียนยังเก็บไว้ และกู้คืนได้)` });
  })
);

router.post(
  "/:id/restore",
  handle(async (req, res) => {
    const id = requireId(req.params.id);
    const user = await loadStudent(id, { allowDeleted: true });
    if (!user.deletedAt) throw new HttpError(400, "บัญชีนี้ไม่ได้ถูกลบ");
    await prisma.user.update({ where: { userId: id }, data: { deletedAt: null, isActive: true } });
    res.json({ success: true, message: `กู้คืนบัญชี ${user.username} เรียบร้อยแล้ว` });
  })
);

module.exports = router;
