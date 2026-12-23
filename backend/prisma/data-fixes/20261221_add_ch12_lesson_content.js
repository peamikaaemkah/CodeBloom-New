// Adds the chapter 1 and 2 sub-lessons (หัวข้อย่อย) from the CodeBloom lesson page Asia sent (21 Dec 2569).
// Each sub-lesson body is rich HTML (marker <!--cbl--> at the start); the learner lesson page renders it
// with frontend/public/lesson-content/cb-lessons.css + cb-lessons.js (interactive diagrams, run buttons, mini quizzes).
// - Chapters are matched by lesson.order_index (1 and 2).
// - A chapter that already has sub-lessons is skipped, unless --replace is given
//   (then its old sub-lessons and their reading progress are deleted first).
// Usage: node prisma/data-fixes/20261221_add_ch12_lesson_content.js [--dry-run] [--replace]
const path = require("path");
const { prisma } = require("../../src/db");

const DRY = process.argv.includes("--dry-run");
const REPLACE = process.argv.includes("--replace");
const data = require(path.join(__dirname, "20261221_ch12_lesson_content.json"));

async function main() {
  for (const order of Object.keys(data)) {
    const lesson = await prisma.lesson.findUnique({
      where: { orderIndex: Number(order) },
      include: { subLessons: { select: { subLessonId: true, subLessonName: true } } },
    });
    if (!lesson) throw new Error(`ไม่พบบทที่ ${order} ในฐานข้อมูล`);
    const items = data[order];
    console.log(`บทที่ ${order} (lesson_id ${lesson.lessonId}) "${lesson.lessonName}": มีหัวข้อย่อยเดิม ${lesson.subLessons.length}, จะเพิ่ม ${items.length}`);
    if (lesson.subLessons.length && !REPLACE) {
      console.log("  ข้าม: บทนี้มีหัวข้อย่อยอยู่แล้ว (ใช้ --replace เพื่อแทนที่)");
      continue;
    }
    items.forEach((s) => console.log(`  ${s.order_index}. ${s.title} (${s.content_body.length} ตัวอักษร)`));
    if (DRY) continue;
    await prisma.$transaction(async (tx) => {
      if (lesson.subLessons.length) await tx.subLesson.deleteMany({ where: { lessonId: lesson.lessonId } });
      for (const s of items) {
        await tx.subLesson.create({
          data: { lessonId: lesson.lessonId, orderIndex: s.order_index, subLessonName: s.title, contentBody: s.content_body },
        });
      }
    });
    console.log("  บันทึกแล้ว");
  }
  if (DRY) console.log("(dry run: ยังไม่ได้บันทึกอะไร)");
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
