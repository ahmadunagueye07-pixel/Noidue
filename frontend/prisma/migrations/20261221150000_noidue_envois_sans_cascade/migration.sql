-- Un envoi (MediaUpload) ne disparaît plus avec son espace : purgeExpiredUploads
-- retrouve ainsi ses fichiers (photo de profil abandonnée, fichier arrivé après
-- l'effacement) et les supprime une fois le lien d'envoi expiré.
ALTER TABLE "MediaUpload" DROP CONSTRAINT "MediaUpload_coupleId_fkey";
