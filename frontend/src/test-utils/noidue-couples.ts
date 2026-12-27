// Test helper: couples written straight into the database, with the evenings
// they took part in. For the counters of the administration.
import { testDb } from './noidue-db';

let n = 0;

export interface CoupleOptions {
  /** First day together; null = still waiting for the partner (one account). */
  start: string | null;
  /** Days with [present, answered] partners: '2026-12-20': [2, 1]. */
  days?: Record<string, [present: number, answered: number]>;
  premiumUntil?: Date;
  trialEndsAt?: Date;
  closedAt?: Date;
  /** When the accounts were created; the first day at 10:00 by default. */
  createdAt?: Date;
}

export interface MadeCouple {
  id: string;
  users: string[];
}

export async function makeCouple(o: CoupleOptions): Promise<MadeCouple> {
  const k = ++n;
  const createdAt = o.createdAt ?? new Date(`${o.start ?? '2026-12-20'}T10:00:00+01:00`);
  const users: string[] = [];
  for (const who of o.start === null ? ['a'] : ['a', 'b']) {
    const u = await testDb.user.create({
      data: {
        email: `${who}${k}@noidue.test`,
        firstName: who,
        emailVerifiedAt: createdAt,
        createdAt,
      },
    });
    users.push(u.id);
  }
  const { id } = await testDb.couple.create({
    data: {
      inviteCode: `T${k}`,
      inviteExpiresAt: createdAt,
      startedAt: o.start,
      createdAt,
      ...(o.premiumUntil ? { premiumUntil: o.premiumUntil } : {}),
      ...(o.trialEndsAt ? { trialEndsAt: o.trialEndsAt } : {}),
      ...(o.closedAt ? { closedAt: o.closedAt } : {}),
      members: { create: users.map((userId) => ({ userId, joinedAt: createdAt })) },
      days: {
        create: Object.entries(o.days ?? {}).map(([day, [present, answered]]) => ({
          day,
          presentUserIds: users.slice(0, present),
          answeredUserIds: users.slice(0, answered),
        })),
      },
    },
  });
  return { id, users };
}
