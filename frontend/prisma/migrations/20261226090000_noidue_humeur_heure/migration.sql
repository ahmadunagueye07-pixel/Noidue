-- When the mood was chosen on the phone: one sent late never replaces a newer one.
ALTER TABLE "Mood" ADD COLUMN "chosenAt" TIMESTAMP(3);
