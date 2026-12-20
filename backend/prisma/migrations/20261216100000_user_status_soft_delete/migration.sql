-- Admin student management: account status and soft delete (results and scores are kept)
ALTER TABLE "user" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "deleted_at" TIMESTAMP(3);

-- Matching questions give partial credit (e.g. 3 of 4 pairs = 0.75), so knowledge counts become decimals
ALTER TABLE "user_mastery" ALTER COLUMN "correct_count" SET DATA TYPE DOUBLE PRECISION,
ALTER COLUMN "wrong_count" SET DATA TYPE DOUBLE PRECISION;
