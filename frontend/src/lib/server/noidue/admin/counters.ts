// Les compteurs anonymes de l'administration : un jour, un nom, un nombre.
// Deux sources : ce qui arrive (une erreur, une session de l'app), compté tout
// de suite ; et ce que fut chaque jour (couples actifs, flammes…), relevé en
// base sans lire un seul contenu. Un jour passé ne redescend pas : un couple
// qui efface son compte n'efface pas l'histoire, qui ne garde rien de lui.
import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { addDays, coupleDay } from '../day';

/** The day of the administration: the one of the couples, in Italy. */
export const adminDay = (at: Date): string => coupleDay(at, 'Europe/Rome');

/** What happens, one at a time. */
export type EventCounter =
  | 'error503'
  | 'error500'
  | 'session.android'
  | 'session.ios'
  | 'crash.android'
  | 'crash.ios';

/** What a day was: these only go up while the day is still read again. */
export type DayCounter =
  | 'newCouples'
  | 'newWithProject'
  | 'active'
  | 'active3'
  | 'active7'
  | 'both'
  | 'flames'
  | 'moods'
  | 'projects'
  | 'steps'
  | 'kept30';

/** How many there were at the end of the day. */
export type LevelCounter = 'users' | 'couples' | 'premium' | 'trial';

export type CounterName = EventCounter | DayCounter | LevelCounter;
export type Counters = Map<CounterName, Map<string, number>>;

/** An answer written offline arrives later: these days are read again. */
const OPEN_DAYS = 3;
/** The page reads itself again every minute: once is enough for everybody. */
const FRESH_MS = 55_000;
const BEAT = 'counters';

export async function bump(name: EventCounter, n = 1, now = new Date()): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO "DailyCounter" ("day", "name", "value") VALUES (${adminDay(now)}, ${name}, ${n})
    ON CONFLICT ("day", "name") DO UPDATE SET "value" = "DailyCounter"."value" + EXCLUDED."value"`;
}

/** The day in Rome of a timestamp the database keeps in UTC. */
const romeDay = (column: Prisma.Sql) =>
  Prisma.sql`to_char((${column} AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD')`;
/** `day` (text) moved by `n` days. */
const shifted = (day: Prisma.Sql, n: number) =>
  Prisma.sql`to_char(${day}::date + ${Prisma.raw(String(n))}, 'YYYY-MM-DD')`;

/** Midnight of each day, on a clock without a time zone: Rome's comes after. */
const eachDay = (from: string, to: string) =>
  Prisma.sql`generate_series(${from}::date::timestamp, ${to}::date::timestamp, interval '1 day')`;

/**
 * Accounts of people who use Noidue: confirmed, not erased, and not the ones
 * that only open the administration.
 */
export const REAL_ACCOUNT = Prisma.sql`
  u."emailVerifiedAt" IS NOT NULL
  AND u."email" NOT LIKE 'deleted+%@noidue.invalid'
  AND NOT (
    u."firstName" IS NULL
    AND EXISTS (SELECT 1 FROM "AdminProfile" a WHERE a."userId" = u."id")
    AND NOT EXISTS (SELECT 1 FROM "CoupleMember" m WHERE m."userId" = u."id")
  )`;
/** Two people, in a space nobody has left. */
export const LINKED = Prisma.sql`c."startedAt" IS NOT NULL AND c."closedAt" IS NULL`;

function dayCounters(from: string, today: string): Prisma.Sql {
  const inRange = (day: Prisma.Sql) => Prisma.sql`${day} BETWEEN ${from} AND ${today}`;
  const doneDay = romeDay(Prisma.sql`s."doneAt"`);
  const projectDay = romeDay(Prisma.sql`p."createdAt"`);
  const start = Prisma.sql`c."startedAt"`;
  return Prisma.sql`
    INSERT INTO "DailyCounter" ("day", "name", "value")
    SELECT ${start}, 'newCouples', count(*)::int
      FROM "Couple" c WHERE ${inRange(start)} GROUP BY 1
    UNION ALL
    SELECT ${start}, 'newWithProject', count(*)::int
      FROM "Couple" c
      WHERE ${inRange(start)} AND EXISTS (
        SELECT 1 FROM "LifeProject" p
        WHERE p."coupleId" = c."id" AND ${projectDay} <= ${shifted(start, 1)})
      GROUP BY 1
    UNION ALL
    SELECT r."day", 'active', count(*)::int
      FROM "DayRecord" r JOIN "Couple" c ON c."id" = r."coupleId"
      WHERE ${inRange(Prisma.sql`r."day"`)} AND ${start} IS NOT NULL
        AND cardinality(r."presentUserIds") > 0
      GROUP BY 1
    UNION ALL
    SELECT to_char(g, 'YYYY-MM-DD'), w."name", count(DISTINCT r."coupleId")::int
      FROM ${eachDay(from, today)} g
      CROSS JOIN (VALUES ('active3', 2), ('active7', 6)) AS w("name", "back")
      JOIN "DayRecord" r ON cardinality(r."presentUserIds") > 0
        AND r."day" BETWEEN to_char(g - make_interval(days => w."back"), 'YYYY-MM-DD')
          AND to_char(g, 'YYYY-MM-DD')
      JOIN "Couple" c ON c."id" = r."coupleId"
      WHERE ${LINKED} GROUP BY 1, 2
    UNION ALL
    SELECT r."day", 'both', count(*)::int
      FROM "DayRecord" r
      WHERE ${inRange(Prisma.sql`r."day"`)} AND cardinality(r."answeredUserIds") > 1
      GROUP BY 1
    UNION ALL
    SELECT f."day", 'flames', count(DISTINCT f."coupleId")::int
      FROM (
        SELECT r."coupleId", r."day" FROM "DayRecord" r
          WHERE r."day" BETWEEN ${from} AND ${today} AND cardinality(r."presentUserIds") > 1
        UNION
        SELECT r."coupleId", ${shifted(Prisma.sql`r."day"`, 1)} FROM "DayRecord" r
          WHERE r."day" BETWEEN ${addDays(from, -1)} AND ${addDays(today, -1)}
            AND cardinality(r."presentUserIds") > 1
      ) f JOIN "Couple" c ON c."id" = f."coupleId"
      WHERE ${LINKED} GROUP BY 1
    UNION ALL
    SELECT m."day", 'moods', count(*)::int
      FROM "Mood" m WHERE ${inRange(Prisma.sql`m."day"`)} GROUP BY 1
    UNION ALL
    SELECT ${projectDay}, 'projects', count(*)::int
      FROM "LifeProject" p WHERE ${inRange(projectDay)} GROUP BY 1
    UNION ALL
    SELECT ${doneDay}, 'steps', count(*)::int
      FROM "ProjectStep" s WHERE s."doneAt" IS NOT NULL AND ${inRange(doneDay)} GROUP BY 1
    UNION ALL
    SELECT ${shifted(start, 30)}, 'kept30', count(*)::int
      FROM "Couple" c
      WHERE ${LINKED} AND ${start} BETWEEN ${addDays(from, -30)} AND ${addDays(today, -30)}
        AND EXISTS (
          SELECT 1 FROM "DayRecord" r
          WHERE r."coupleId" = c."id" AND cardinality(r."presentUserIds") > 0
            AND r."day" BETWEEN ${shifted(start, 24)} AND ${shifted(start, 30)})
      GROUP BY 1
    ON CONFLICT ("day", "name") DO UPDATE
      SET "value" = GREATEST("DailyCounter"."value", EXCLUDED."value")`;
}

/** Past days keep the number they had: only a missing one is worked out. */
function levelCounters(from: string, today: string, now: Date): Prisma.Sql {
  const premium = Prisma.sql`c."premiumUntil" IS NOT NULL AND c."premiumUntil" > ${now}`;
  return Prisma.sql`
    WITH days AS (
      SELECT to_char(g, 'YYYY-MM-DD') AS "day",
             ((g + interval '1 day') AT TIME ZONE 'Europe/Rome') AT TIME ZONE 'UTC' AS "end"
      FROM ${eachDay(from, today)} g
    )
    INSERT INTO "DailyCounter" ("day", "name", "value")
    SELECT d."day", 'users', (
        SELECT count(*) FROM "User" u WHERE ${REAL_ACCOUNT} AND u."createdAt" < d."end")::int
      FROM days d
    UNION ALL
    SELECT d."day", 'couples', (
        SELECT count(*) FROM "Couple" c
        WHERE c."startedAt" <= d."day" AND (c."closedAt" IS NULL OR c."closedAt" >= d."end"))::int
      FROM days d
    UNION ALL
    SELECT ${today}, 'premium', (SELECT count(*) FROM "Couple" c WHERE ${LINKED} AND ${premium})::int
    UNION ALL
    SELECT ${today}, 'trial', (
        SELECT count(*) FROM "Couple" c
        WHERE ${LINKED} AND NOT (${premium})
          AND c."trialEndsAt" IS NOT NULL AND c."trialEndsAt" > ${now})::int
    ON CONFLICT ("day", "name") DO UPDATE
      SET "value" = CASE WHEN "DailyCounter"."day" = ${today}
        THEN EXCLUDED."value" ELSE "DailyCounter"."value" END`;
}

/**
 * Reads the days that are still open, and those nobody has read yet: the
 * evening clock does it, and so does the dashboard when it is opened.
 */
export async function refreshCounters(now = new Date()): Promise<void> {
  const today = adminDay(now);
  await prisma.$transaction(async (tx) => {
    // Compiling these queries takes Postgres 50 times longer than running them.
    await tx.$executeRaw`SET LOCAL jit = off`;
    // One reading at a time; whoever waited finds it done.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('noidue:counters'))`;
    const beat = await tx.heartbeat.findUnique({ where: { name: BEAT } });
    if (beat && now.getTime() - beat.at.getTime() < FRESH_MS) return;
    let from = today;
    if (beat) {
      const last = adminDay(beat.at);
      from = addDays(last < today ? last : today, -OPEN_DAYS);
    } else {
      const first = await tx.couple.aggregate({ _min: { startedAt: true } });
      if (first._min.startedAt && first._min.startedAt < today) from = first._min.startedAt;
    }
    await tx.$executeRaw(dayCounters(from, today));
    await tx.$executeRaw(levelCounters(from, today, now));
    await tx.heartbeat.upsert({
      where: { name: BEAT },
      create: { name: BEAT, at: now },
      update: { at: now },
    });
  });
}

export async function readCounters(
  from: string,
  to: string,
  names?: CounterName[],
): Promise<Counters> {
  const rows = await prisma.dailyCounter.findMany({
    where: { day: { gte: from, lte: to }, ...(names ? { name: { in: names } } : {}) },
  });
  const out: Counters = new Map();
  for (const { name, day, value } of rows) {
    const byDay = out.get(name as CounterName) ?? new Map<string, number>();
    byDay.set(day, value);
    out.set(name as CounterName, byDay);
  }
  return out;
}
