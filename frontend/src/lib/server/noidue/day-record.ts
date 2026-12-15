// Journal quotidien du couple : qui était là, qui a répondu.
import 'server-only';
import type { Prisma } from '@prisma/client';
import type { prisma } from '@/lib/server/prisma';

/** Record that `userId` took part in `day` (and answered, if so), atomically. */
export async function markDay(
  tx: Prisma.TransactionClient | typeof prisma,
  coupleId: string,
  day: string,
  userId: string,
  answered: boolean,
): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO "DayRecord" ("coupleId", "day", "presentUserIds", "answeredUserIds")
    VALUES (${coupleId}, ${day}, ARRAY[${userId}]::text[], ${answered ? [userId] : []}::text[])
    ON CONFLICT ("coupleId", "day") DO UPDATE SET
      "presentUserIds" = ARRAY(SELECT DISTINCT unnest("DayRecord"."presentUserIds" || EXCLUDED."presentUserIds")),
      "answeredUserIds" = ARRAY(SELECT DISTINCT unnest("DayRecord"."answeredUserIds" || EXCLUDED."answeredUserIds"))`;
}
