-- DropIndex
DROP INDEX "DailyQuestion_coupleId_questionId_key";

-- CreateIndex
CREATE INDEX "DailyQuestion_coupleId_questionId_idx" ON "DailyQuestion"("coupleId", "questionId");
