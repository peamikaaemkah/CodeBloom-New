-- Reading progress per sub-topic: the chapter Exercise opens once every sub-topic is read
CREATE TABLE "sub_lesson_progress" (
    "user_id" INTEGER NOT NULL,
    "sub_lesson_id" INTEGER NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),

    CONSTRAINT "sub_lesson_progress_pkey" PRIMARY KEY ("user_id","sub_lesson_id")
);

ALTER TABLE "sub_lesson_progress" ADD CONSTRAINT "sub_lesson_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "sub_lesson_progress" ADD CONSTRAINT "sub_lesson_progress_sub_lesson_id_fkey" FOREIGN KEY ("sub_lesson_id") REFERENCES "sub_lesson"("sub_lesson_id") ON DELETE CASCADE ON UPDATE CASCADE;
