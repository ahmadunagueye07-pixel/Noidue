// Real-Postgres harness for Noidue domain tests.
// Set NOIDUE_TEST_DATABASE_URL to a migrated, disposable database; without
// it, suites using `describeDb` are skipped. Import BEFORE any module that
// imports `@/lib/server/prisma` (vi.mock is hoisted at module level).
import { afterAll, beforeEach, describe, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';

const url = process.env.NOIDUE_TEST_DATABASE_URL;

export const testDb: PrismaClient = url
  ? new PrismaClient({ datasources: { db: { url } } })
  : (null as unknown as PrismaClient);

vi.mock('@/lib/server/prisma', () => ({ prisma: testDb }));

export const describeDb = url ? describe : describe.skip;

if (url) {
  beforeEach(async () => {
    await testDb.$executeRawUnsafe(
      'TRUNCATE "PushJob", "DayRecord", "Mood", "Answer", "DailyQuestion", "LifeProject", "CoupleMember", "Couple", "OAuthAccount", "User" CASCADE',
    );
  });
  afterAll(async () => {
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
