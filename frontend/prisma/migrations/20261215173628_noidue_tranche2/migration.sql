-- AlterTable
ALTER TABLE "Couple" ADD COLUMN     "city" TEXT,
ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "formerMemberId" TEXT,
ADD COLUMN     "ritualTimeChangedDay" TEXT,
ADD COLUMN     "ritualTimePrev" TEXT,
ADD COLUMN     "since" TEXT;

-- AlterTable
ALTER TABLE "LifeProject" ADD COLUMN     "discuss" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "goalCents" INTEGER,
ADD COLUMN     "savedCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "targetDate" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "appleRefreshToken" TEXT,
ADD COLUMN     "cycleLastStart" TEXT,
ADD COLUMN     "cycleLength" INTEGER,
ADD COLUMN     "morningMoodTime" TEXT,
ADD COLUMN     "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "ProjectStep" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "ownerId" TEXT,
    "dueLabel" TEXT,
    "doneAt" TIMESTAMP(3),
    "doneById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectStep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectStep_projectId_position_idx" ON "ProjectStep"("projectId", "position");

-- AddForeignKey
ALTER TABLE "ProjectStep" ADD CONSTRAINT "ProjectStep_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "LifeProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
