import { beforeEach, describe, expect, it, vi } from 'vitest';
import { describeDb, testDb } from '@/test-utils/noidue-db';
import { OWNER, signedInOwner } from '@/test-utils/noidue-console';

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock('@/lib/server/prisma', async () => ({
  prisma: (await import('@/test-utils/noidue-db')).testDb,
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
  }),
}));

import { admit } from './session';
import {
  currentSession,
  knownCouples,
  notifyChoices,
  pageLang,
  pageStage,
  requireAdmin,
} from './page';

/** Where a page sends the browser instead of showing itself. */
async function sentTo(page: Promise<unknown>): Promise<string> {
  const err = await page.then(
    () => null,
    (e: { digest?: string }) => e,
  );
  return /^NEXT_REDIRECT;\w+;([^;]+);307;$/.exec(err?.digest ?? '')?.[1] ?? `shown (${err})`;
}

beforeEach(() => {
  jar.clear();
  vi.stubEnv('NOIDUE_ADMIN_EMAILS', OWNER);
  vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64'));
});

describeDb('a page of the administration', () => {
  it('opens for the owner, both steps done', async () => {
    const { token, userId } = await signedInOwner();
    jar.set('noidue-admin', token);
    expect(await requireAdmin('/admin')).toMatchObject({ userId, email: OWNER, step: 'in' });
    expect(await currentSession()).toMatchObject({ userId });
  });

  it('sends whoever only did the first step to the second', async () => {
    jar.set('noidue-admin', (await admit(OWNER))!);
    expect(await sentTo(requireAdmin('/admin/abonnements'))).toBe('/admin/verification');
  });

  it('sends everybody else to the sign-in page, which says why and comes back', async () => {
    const closed = '/admin/connexion?motif=ferme';
    expect(await sentTo(requireAdmin('/admin'))).toBe(closed);
    jar.set('noidue-admin', 'invented');
    expect(await sentTo(requireAdmin('/admin/supervision?alerte=a1'))).toBe(
      `${closed}&suite=%2Fadmin%2Fsupervision%3Falerte%3Da1`,
    );
    const { token } = await signedInOwner();
    jar.set('noidue-admin', token);
    await testDb.adminSession.updateMany({ data: { seenAt: new Date(Date.now() - 31 * 60_000) } });
    expect(await sentTo(requireAdmin('/admin'))).toBe(closed);
  });
});

describeDb('how the owner wants to be told', () => {
  it('the serious alerts, without mail or phone, until something is chosen', async () => {
    const { userId } = await signedInOwner();
    expect(await notifyChoices(userId)).toEqual({ mail: false, level: 'WARN', devices: 0 });
  });

  it('what was chosen, and the devices of this person only', async () => {
    const { userId } = await signedInOwner();
    await testDb.adminProfile.update({
      where: { userId },
      data: { notifyMail: true, notifyLevel: 'CRIT' },
    });
    const other = await testDb.user.create({ data: { email: 'someone@noidue.test' } });
    const key = { p256dh: 'p', auth: 'a' };
    await testDb.adminDevice.createMany({
      data: [
        { userId, endpoint: 'https://push.example/1', ...key },
        { userId, endpoint: 'https://push.example/2', ...key },
        { userId: other.id, endpoint: 'https://push.example/3', ...key },
      ],
    });
    expect(await notifyChoices(userId)).toEqual({ mail: true, level: 'CRIT', devices: 2 });
  });
});

describe('what the cookies of this browser choose', () => {
  it('French, unless Italian was chosen', async () => {
    expect(await pageLang()).toBe('fr');
    jar.set('noidue-admin-lang', 'it');
    expect(await pageLang()).toBe('it');
    jar.set('noidue-admin-lang', 'en');
    expect(await pageLang()).toBe('fr');
  });

  it('the view, on a trial server only', async () => {
    jar.set('noidue-admin-view', 'production');
    expect(await pageStage()).toMatchObject({ stage: 'production', trial: true });
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NOIDUE_STAGE', 'beta');
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(await pageStage()).toMatchObject({ stage: 'beta', trial: false });
  });
});

describeDb('how many couples are behind the numbers', () => {
  it('is the last count known, and nothing before the first one', async () => {
    expect(await knownCouples()).toBeNull();
    await testDb.dailyCounter.createMany({
      data: [
        { day: '2026-12-26', name: 'couples', value: 4 },
        { day: '2026-12-27', name: 'couples', value: 9 },
        { day: '2026-12-28', name: 'users', value: 20 },
      ],
    });
    expect(await knownCouples()).toBe(9);
  });
});
