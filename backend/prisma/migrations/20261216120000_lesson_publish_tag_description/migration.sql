-- Lesson publish flag (Published / Draft) and knowledge tag scope description
ALTER TABLE "lesson" ADD COLUMN "is_published" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "knowledge_tag" ADD COLUMN "description" TEXT;
