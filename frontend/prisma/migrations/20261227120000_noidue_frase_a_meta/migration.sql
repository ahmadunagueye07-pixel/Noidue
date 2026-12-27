-- « La frase a metà » : une table en plus, aucune ligne modifiée.
-- CreateTable
CREATE TABLE "SentenceHalf" (
    "id" TEXT NOT NULL,
    "coupleId" TEXT NOT NULL,
    "week" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "promptId" TEXT NOT NULL,
    "first" BOOLEAN NOT NULL,
    "text" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "sealedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SentenceHalf_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SentenceHalf_clientId_key" ON "SentenceHalf"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "SentenceHalf_coupleId_week_userId_key" ON "SentenceHalf"("coupleId", "week", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "SentenceHalf_coupleId_week_first_key" ON "SentenceHalf"("coupleId", "week", "first");

-- AddForeignKey
ALTER TABLE "SentenceHalf" ADD CONSTRAINT "SentenceHalf_coupleId_fkey" FOREIGN KEY ("coupleId") REFERENCES "Couple"("id") ON DELETE CASCADE ON UPDATE CASCADE;

