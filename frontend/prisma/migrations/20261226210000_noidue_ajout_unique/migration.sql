-- Un ajout renvoyé après une coupure ne compte qu'une fois (audit du 26/12/2026) :
-- une table en plus, aucune ligne modifiée.
-- CreateTable
CREATE TABLE "ClientWrite" (
    "userId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClientWrite_pkey" PRIMARY KEY ("userId","clientId")
);

-- CreateIndex
CREATE INDEX "ClientWrite_createdAt_idx" ON "ClientWrite"("createdAt");

-- AddForeignKey
ALTER TABLE "ClientWrite" ADD CONSTRAINT "ClientWrite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
