-- CreateTable
CREATE TABLE "Journey" (
    "id" TEXT NOT NULL,
    "coupleId" TEXT NOT NULL,
    "theme" TEXT NOT NULL,
    "startDay" TEXT NOT NULL,
    "doneDays" INTEGER[],
    "phrase" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Journey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reaction" (
    "coupleId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reaction_pkey" PRIMARY KEY ("coupleId","day","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Journey_coupleId_startDay_key" ON "Journey"("coupleId", "startDay");

-- AddForeignKey
ALTER TABLE "Journey" ADD CONSTRAINT "Journey_coupleId_fkey" FOREIGN KEY ("coupleId") REFERENCES "Couple"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reaction" ADD CONSTRAINT "Reaction_coupleId_fkey" FOREIGN KEY ("coupleId") REFERENCES "Couple"("id") ON DELETE CASCADE ON UPDATE CASCADE;
