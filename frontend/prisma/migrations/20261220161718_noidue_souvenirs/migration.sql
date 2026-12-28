-- CreateEnum
CREATE TYPE "MemoryKind" AS ENUM ('PHOTO', 'VIDEO');

-- CreateTable
CREATE TABLE "Memory" (
    "id" TEXT NOT NULL,
    "coupleId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "kind" "MemoryKind" NOT NULL,
    "day" TEXT NOT NULL,
    "dailyDay" TEXT,
    "inAlbum" BOOLEAN NOT NULL DEFAULT true,
    "title" TEXT,
    "place" TEXT,
    "caption" TEXT,
    "projectId" TEXT,
    "mediaKey" TEXT NOT NULL,
    "thumbKey" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Memory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaUpload" (
    "id" TEXT NOT NULL,
    "coupleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "kind" "MemoryKind" NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "thumbBytes" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaUpload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoragePurge" (
    "id" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoragePurge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GardenNote" (
    "id" TEXT NOT NULL,
    "coupleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GardenNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Memory_coupleId_inAlbum_day_idx" ON "Memory"("coupleId", "inAlbum", "day");

-- CreateIndex
CREATE INDEX "Memory_projectId_idx" ON "Memory"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "Memory_coupleId_authorId_dailyDay_key" ON "Memory"("coupleId", "authorId", "dailyDay");

-- CreateIndex
CREATE INDEX "MediaUpload_userId_createdAt_idx" ON "MediaUpload"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "MediaUpload_coupleId_idx" ON "MediaUpload"("coupleId");

-- CreateIndex
CREATE INDEX "MediaUpload_expiresAt_idx" ON "MediaUpload"("expiresAt");

-- CreateIndex
CREATE INDEX "StoragePurge_createdAt_idx" ON "StoragePurge"("createdAt");

-- CreateIndex
CREATE INDEX "GardenNote_coupleId_userId_createdAt_idx" ON "GardenNote"("coupleId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "GardenNote_userId_idx" ON "GardenNote"("userId");

-- AddForeignKey
ALTER TABLE "Memory" ADD CONSTRAINT "Memory_coupleId_fkey" FOREIGN KEY ("coupleId") REFERENCES "Couple"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Memory" ADD CONSTRAINT "Memory_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "LifeProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaUpload" ADD CONSTRAINT "MediaUpload_coupleId_fkey" FOREIGN KEY ("coupleId") REFERENCES "Couple"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GardenNote" ADD CONSTRAINT "GardenNote_coupleId_fkey" FOREIGN KEY ("coupleId") REFERENCES "Couple"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GardenNote" ADD CONSTRAINT "GardenNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
