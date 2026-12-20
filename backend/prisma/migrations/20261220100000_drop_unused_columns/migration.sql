-- Remove what the system no longer uses (checked with grep over backend, frontend, seeds and data-fixes)
-- lesson.is_published: publishing was removed, every lesson is always visible to learners
ALTER TABLE "lesson" DROP COLUMN "is_published";

-- question.quiz_id: questions are drawn by tag for every quiz type; the column was only ever set, never read
ALTER TABLE "question" DROP CONSTRAINT "question_quiz_id_fkey";
ALTER TABLE "question" DROP COLUMN "quiz_id";

-- sub_lesson.content_url / content_type: never filled (0 rows with data) and not edited in the admin UI
ALTER TABLE "sub_lesson" DROP COLUMN "content_type",
DROP COLUMN "content_url";

-- sub_lesson_tag: empty table, no code reads or writes it (tags belong to lessons via lesson_tag)
ALTER TABLE "sub_lesson_tag" DROP CONSTRAINT "sub_lesson_tag_sub_lesson_id_fkey";
ALTER TABLE "sub_lesson_tag" DROP CONSTRAINT "sub_lesson_tag_tag_id_fkey";
DROP TABLE "sub_lesson_tag";
