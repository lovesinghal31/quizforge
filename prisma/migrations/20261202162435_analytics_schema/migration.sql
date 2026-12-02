-- CreateEnum
CREATE TYPE "MarkingMode" AS ENUM ('DEFAULT', 'UNIFORM', 'CUSTOM');

-- DropForeignKey
ALTER TABLE "attempt_answers" DROP CONSTRAINT "attempt_answers_questionId_fkey";

-- DropForeignKey
ALTER TABLE "attempt_answers" DROP CONSTRAINT "attempt_answers_selectedOptionId_fkey";

-- AlterTable
ALTER TABLE "attempt_answers" ADD COLUMN     "marksAwarded" DECIMAL(10,4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "negativeMarks" DECIMAL(10,4) NOT NULL DEFAULT 0,
ADD COLUMN     "positiveMarks" DECIMAL(10,4) NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "quiz_attempts" ADD COLUMN     "expiresAt" TIMESTAMP(3),
ADD COLUMN     "finalScore" DECIMAL(18,4),
ADD COLUMN     "maximumMarks" DECIMAL(18,4),
ADD COLUMN     "snapshot" JSONB;

-- AlterTable
ALTER TABLE "quizzes" ADD COLUMN     "markingMode" "MarkingMode" NOT NULL DEFAULT 'DEFAULT';

-- CreateIndex
CREATE INDEX "quiz_attempts_quizId_startedAt_idx" ON "quiz_attempts"("quizId", "startedAt");
