// Real-Postgres harness for Noidue domain tests.
// Set NOIDUE_TEST_DATABASE_URL to a migrated, disposable database; without
// it, suites using `describeDb` are skipped. Import BEFORE any module that
// imports `@/lib/server/prisma` (vi.mock is hoisted at module level).
import { afterAll, beforeAll, beforeEach, describe, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';

const url = process.env.NOIDUE_TEST_DATABASE_URL;

// One connection per test file, so the session-level advisory lock below is
// held and released on the same connection.
function withSingleConnection(u: string): string {
  return `${u}${u.includes('?') ? '&' : '?'}connection_limit=1`;
}

export const testDb: PrismaClient = url
  ? new PrismaClient({ datasources: { db: { url: withSingleConnection(url) } } })
  : (null as unknown as PrismaClient);

vi.mock('@/lib/server/prisma', () => ({ prisma: testDb }));

export const describeDb = url ? describe : describe.skip;

// Vitest runs test files in parallel; they share one database. The lock
// serializes DB-backed files so one file's TRUNCATE never hits another's data.
const LOCK_KEY = 74_201_215;

if (url) {
  beforeAll(async () => {
    await testDb.$executeRawUnsafe(`SELECT pg_advisory_lock(${LOCK_KEY})`);
  }, 120_000);
  beforeEach(async () => {
    await testDb.$executeRawUnsafe(
      // The first ones have no foreign key: CASCADE does not reach them.
      'TRUNCATE "AdminAlert", "AppReport", "DailyCounter", "Heartbeat", "Coupon", "PremiumCode", "StoragePurge", "MediaUpload", "PushJob", "DayRecord", "Mood", "Answer", "DailyQuestion", "ProjectStep", "LifeProject", "CoupleMember", "Couple", "OAuthAccount", "User" CASCADE',
    );
  });
  afterAll(async () => {
    await testDb.$executeRawUnsafe(`SELECT pg_advisory_unlock(${LOCK_KEY})`);
    await testDb.$disconnect();
  });
}

export async function makeUser(firstName: string): Promise<string> {
  const u = await testDb.user.create({
    data: {
      email: `${firstName.toLowerCase()}@noidue.test`,
      firstName,
      emailVerifiedAt: new Date(),
    },
  });
  return u.id;
}
