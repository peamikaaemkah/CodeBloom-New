// Update chapter 2 to "คลังโจทย์ (6).pdf" (Asia, 21 Dec 2569).
// PDF (6) has the same questions as PDF (5) for Tag 2-4 except:
//   + Tag "การประกาศ กำหนดค่า และใช้งานตัวแปร": new fill-in item (Variable Declaration, medium, ข้อที่ 2)
//   - Tag "การตรวจสอบและควบคุมการเข้าถึงตัวแปร": Logic Condition medium MC "int number = 10; ... จะแสดงผลลัพธ์ใด" removed
// The removed question is deleted, or detached (tag removed) if a learner has already answered it.
// Usage: node prisma/data-fixes/20261221b_ch2_apply_pdf6.js [--dry-run]
const { prisma } = require("../../src/db");
const DRY = process.argv.includes("--dry-run");

const NEW_Q = {
  tag: "การประกาศ กำหนดค่า และใช้งานตัวแปร",
  questionText: "การประกาศตัวแปรในภาษา Java ต้องระบุ __________ และชื่อตัวแปร\n\nตัวเลือก: ชนิดข้อมูล | ค่าคงที่ | คำสั่งแสดงผล | ตัวดำเนินการ",
  wordBank: ["ชนิดข้อมูล", "ค่าคงที่", "คำสั่งแสดงผล", "ตัวดำเนินการ"],
  answers: ["ชนิดข้อมูล", "Data Type"],
  explanation:
    "การประกาศตัวแปรในภาษา Java ต้องระบุชนิดข้อมูล (Data Type) เพื่อกำหนดประเภทของค่าที่ตัวแปรสามารถจัดเก็บได้ ตามด้วยชื่อตัวแปร เช่น int age; ซึ่งเป็นการประกาศตัวแปรชื่อ age ที่จัดเก็บข้อมูลจำนวนเต็ม",
};
const REMOVE_TAG = "การตรวจสอบและควบคุมการเข้าถึงตัวแปร";

async function main() {
  const tags = await prisma.knowledgeTag.findMany({ where: { tagName: { in: [NEW_Q.tag, REMOVE_TAG] } } });
  const tagId = Object.fromEntries(tags.map((t) => [t.tagName, t.tagId]));
  if (!tagId[NEW_Q.tag] || !tagId[REMOVE_TAG]) throw new Error("ไม่พบ Tag: " + tags.map((t) => t.tagName).join(", "));
  const level = await prisma.difficultyLevel.findUnique({ where: { levelName: "MEDIUM" } });

  const candidates = await prisma.question.findMany({
    where: { tagId: tagId[REMOVE_TAG], questionText: { contains: "เมื่อโปรแกรมทำงาน จะแสดงผลลัพธ์ใด" } },
    select: { questionId: true, questionData: true, _count: { select: { submissions: true, resultQuestions: true } } },
  });
  const target = candidates.filter((q) => String(q.questionData?.codeSnippet || "").includes("int number = 10;"));
  if (target.length > 1) throw new Error("เจอข้อที่จะลบมากกว่า 1 ข้อ: " + target.map((q) => q.questionId).join(","));
  const exists = await prisma.question.count({ where: { tagId: tagId[NEW_Q.tag], questionText: NEW_Q.questionText } });

  const t = target[0];
  const used = t && t._count.submissions + t._count.resultQuestions > 0;
  console.log(t ? `ข้อที่จะเอาออก: #${t.questionId} (${used ? "เคยมีผู้ทำ: ถอดออกจากบท" : "ลบ"})` : "ไม่พบข้อที่จะเอาออก (อาจเอาออกไปแล้ว)");
  console.log(exists ? "ข้อใหม่มีอยู่แล้ว ไม่เพิ่มซ้ำ" : "จะเพิ่มข้อเติมคำใหม่ 1 ข้อ");
  if (DRY) return console.log("(dry run: ยังไม่ได้เปลี่ยนข้อมูล)");

  await prisma.$transaction(async (tx) => {
    if (t && used) await tx.question.update({ where: { questionId: t.questionId }, data: { tagId: null } });
    if (t && !used) await tx.question.delete({ where: { questionId: t.questionId } });
    if (!exists)
      await tx.question.create({
        data: {
          tagId: tagId[NEW_Q.tag],
          levelId: level.levelId,
          questionText: NEW_Q.questionText,
          questionType: "FILL_IN_BLANK",
          questionData: { wordBank: NEW_Q.wordBank },
          correctAnswer: { answers: NEW_Q.answers, case_sensitive: false },
          explanation: NEW_Q.explanation,
        },
      });
  });
  const counts = await prisma.question.groupBy({ by: ["tagId"], where: { tagId: { in: Object.values(tagId) } }, _count: true });
  console.log("เสร็จแล้ว:", counts.map((c) => `${tags.find((x) => x.tagId === c.tagId).tagName}=${c._count}`).join(", "));
}

main()
  .catch((err) => {
    console.error("ล้มเหลว:", err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
