-- Parties à deux (audit du 26/12/2026) : ajouts seuls, aucune ligne modifiée.
-- AlterTable
ALTER TABLE "GameSession" ADD COLUMN     "deck" JSONB,
ADD COLUMN     "seenBy" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "GamePick" ADD COLUMN     "text" TEXT;
