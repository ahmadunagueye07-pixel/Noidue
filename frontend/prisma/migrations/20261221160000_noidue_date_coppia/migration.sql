-- AlterTable
ALTER TABLE "User" ADD COLUMN     "birthday" TEXT;

-- CreateTable
CREATE TABLE "CoupleDate" (
    "id" TEXT NOT NULL,
    "coupleId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "monthDay" TEXT NOT NULL,
    "year" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoupleDate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoupleDate_coupleId_idx" ON "CoupleDate"("coupleId");

-- CreateIndex
CREATE INDEX "CoupleDate_monthDay_idx" ON "CoupleDate"("monthDay");

-- CreateIndex
CREATE INDEX "User_birthday_idx" ON "User"("birthday");

-- AddForeignKey
ALTER TABLE "CoupleDate" ADD CONSTRAINT "CoupleDate_coupleId_fkey" FOREIGN KEY ("coupleId") REFERENCES "Couple"("id") ON DELETE CASCADE ON UPDATE CASCADE;

