-- Foto del profilo : id de l'envoi qui a fixé ses clés (users/<id>/photo/<photoId>/).
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "photoId" TEXT;
