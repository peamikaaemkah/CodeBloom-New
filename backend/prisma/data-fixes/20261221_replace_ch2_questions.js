// Replace the chapter 2 question bank with the set from "คลังโจทย์ (5).pdf" (Asia, 21 Dec 2569).
// Same approach as 20261217_replace_ch1_questions.js:
// - Chapter 2 questions nobody has answered are deleted.
// - Questions that learners already answered can't be deleted without changing score history,
//   so they are detached instead (tag removed): they no longer appear in any test,
//   but old results still show them.
// - The 120 questions in 20261221_ch2_questions.json are added to the 4 chapter 2 tags.
//   Fill-in-the-blank items keep the PDF's 4 options as a word bank shown under the question,
//   and the learner types the answer.
// Usage: node prisma/data-fixes/20261221_replace_ch2_questions.js [--dry-run]
const path = require("path");
const { prisma } = require("../../src/db");

const DRY = process.argv.includes("--dry-run");
const TAGS = [
  "พื้นฐานตัวแปรและชนิดข้อมูล",
  "การประกาศ กำหนดค่า และใช้งานตัวแปร",
  "การตรวจสอบและควบคุมการเข้าถึงตัวแปร",
  "การแปลงชนิดข้อมูล",
];
const items = require(path.join(__dirname, "20261221_ch2_questions.json"));

async function main() {
  const tags = await prisma.knowledgeTag.findMany({ where: { tagName: { in: TAGS } }, include: { lessonTags: true } });
  if (tags.length !== TAGS.length) throw new Error("ไม่พบ Tag ของบทที่ 2 ครบ 4 Tag, พบ: " + tags.map((t) => t.tagName).join(", "));
  const lessonIds = [...new Set(tags.flatMap((t) => t.lessonTags.map((l) => l.lessonId)))];
  if (lessonIds.length !== 1) throw new Error("Tag ของบทที่ 2 ไม่ได้อยู่บทเดียวกัน: " + lessonIds.join(","));
  const lessonId = lessonIds[0];
  const tagIdByName = Object.fromEntries(tags.map((t) => [t.tagName, t.tagId]));
  const levels = {};
  for (const name of ["EASY", "MEDIUM", "HARD"]) {
    levels[name] = (await prisma.difficultyLevel.upsert({ where: { levelName: name }, update: {}, create: { levelName: name } })).levelId;
  }

  const old = await prisma.question.findMany({
    where: { tagId: { in: Object.values(tagIdByName) } },
    select: { questionId: true, questionText: true, _count: { select: { submissions: true, resultQuestions: true } } },
    orderBy: { questionId: "asc" },
  });
  const used = old.filter((q) => q._count.submissions + q._count.resultQuestions > 0);
  const unused = old.filter((q) => q._count.submissions + q._count.resultQuestions === 0);

  const rows = items.map((it) => {
    const tagId = tagIdByName[it.tag];
    if (!tagId) throw new Error("Tag ไม่ตรง: " + it.tag);
    let questionText = it.question_text;
    let questionData, correctAnswer;
    if (it.question_type === "MATCHING") {
      questionData = { pairs: it.pairs };
      correctAnswer = { pairs: it.pairs.map((p) => [p.left, p.right]) };
    } else if (it.question_type === "FILL_IN_BLANK") {
      if (!it.answers?.length || !it.word_bank.includes(it.answers[0])) throw new Error("เฉลยเติมคำผิด: " + it.question_text);
      questionText += "\n\nตัวเลือก: " + it.word_bank.join(" | ");
      questionData = { wordBank: it.word_bank };
      correctAnswer = { answers: it.answers, case_sensitive: false };
    } else {
      if (it.choices.length !== 4 || new Set(it.choices).size !== 4) throw new Error("ตัวเลือกผิด: " + it.question_text);
      if (!["A", "B", "C", "D"].includes(it.correctAnswer)) throw new Error("เฉลยผิด: " + it.question_text);
      questionData = { choices: it.choices };
      correctAnswer = { answer: it.correctAnswer };
    }
    if (it.code_snippet) questionData.codeSnippet = it.code_snippet;
    return {
      tagId,
      levelId: levels[it.difficulty],
      questionText,
      questionType: it.question_type,
      questionData,
      correctAnswer,
      explanation: it.explanation || null,
    };
  });

  console.log(`บทที่ 2 = lesson ${lessonId}`);
  console.log(`ข้อสอบเดิม ${old.length} ข้อ: ลบ ${unused.length} ข้อ, เคยมีผู้ทำแล้ว (ถอดออกจากบท ไม่ลบ) ${used.length} ข้อ`);
  for (const q of used) console.log(`  - #${q.questionId} (คำตอบ ${q._count.submissions}, รอบสอบ ${q._count.resultQuestions}) ${q.questionText.slice(0, 60)}`);
  console.log(`เพิ่มข้อสอบใหม่ ${rows.length} ข้อ`);
  if (DRY) return console.log("(dry run: ยังไม่ได้เปลี่ยนข้อมูล)");

  await prisma.$transaction(async (tx) => {
    if (unused.length) await tx.question.deleteMany({ where: { questionId: { in: unused.map((q) => q.questionId) } } });
    if (used.length) await tx.question.updateMany({ where: { questionId: { in: used.map((q) => q.questionId) } }, data: { tagId: null } });
    await tx.question.createMany({ data: rows });
  });
  const counts = await prisma.question.groupBy({ by: ["tagId"], where: { tagId: { in: Object.values(tagIdByName) } }, _count: true });
  console.log("เสร็จแล้ว จำนวนข้อสอบต่อ Tag:", counts.map((c) => `${tags.find((t) => t.tagId === c.tagId).tagName}=${c._count}`).join(", "));
}

main()
  .catch((err) => {
    console.error("ล้มเหลว:", err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
