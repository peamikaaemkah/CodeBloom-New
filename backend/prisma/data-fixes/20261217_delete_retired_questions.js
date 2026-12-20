// Permanently delete retired questions (tagId = null) together with their answers
// (submission, submission_result) and round links (result_question) via ON DELETE CASCADE.
// Asia asked on 17 Dec 2569 to delete the old chapter 1 questions for good.
// Usage: node prisma/data-fixes/20261217_delete_retired_questions.js [--dry-run]
const { prisma } = require("../../src/db");
const DRY = process.argv.includes("--dry-run");

async function main() {
  const qs = await prisma.question.findMany({
    where: { tagId: null },
    select: { questionId: true, questionText: true, _count: { select: { submissions: true, resultQuestions: true } } },
    orderBy: { questionId: "asc" },
  });
  console.log(`ข้อสอบที่ถูกถอดออก (ไม่มี Tag) ${qs.length} ข้อ`);
  for (const q of qs) console.log(`  - #${q.questionId} (คำตอบ ${q._count.submissions}, รอบสอบ ${q._count.resultQuestions}) ${q.questionText.slice(0, 60)}`);
  if (DRY || !qs.length) return console.log(DRY ? "(dry run: ยังไม่ได้ลบ)" : "ไม่มีอะไรต้องลบ");
  const r = await prisma.question.deleteMany({ where: { questionId: { in: qs.map((q) => q.questionId) }, tagId: null } });
  console.log(`ลบถาวรแล้ว ${r.count} ข้อ (คำตอบและรอบสอบที่เกี่ยวข้องถูกลบตามไปด้วย)`);
  console.log(`เหลือข้อสอบทั้งหมด ${await prisma.question.count()} ข้อ`);
}
main().catch((e) => { console.error("ล้มเหลว:", e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
