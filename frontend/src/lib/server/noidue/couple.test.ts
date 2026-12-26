import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { leaveCouple } from './account';
import {
  CoupleError,
  createCouple,
  getCoupleState,
  joinCouple,
  loadCoupleContext,
  regenerateInvite,
  updateSettings,
  withSerializableRetry,
} from './couple';
import { saveOnboardingProjects } from './projects';
import { buildToday } from './ritual';

const NOW = new Date('2026-12-12T19:47:00Z');
const rome = (hhmm: string, day = '2026-12-15') => new Date(`${day}T${hhmm}:00+01:00`);

async function paired(): Promise<{ g: string; m: string }> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await createCouple(g, rome('10:00'));
  await joinCouple(m, c.inviteCode, rome('10:00'));
  return { g, m };
}

describeDb('couple', () => {
  it('creating twice returns the same waiting couple', async () => {
    const g = await makeUser('Giulia');
    const a = await createCouple(g, NOW);
    const b = await createCouple(g, NOW);
    expect(b.id).toBe(a.id);
    expect(a.status).toBe('WAITING');
    expect(a.partner).toBeNull();
    expect(a.inviteDisplay).toMatch(/^G&[A-Z]-[0-9]{3}[0-9A-Z]$/);
    expect(a.inviteUrl).toMatch(/\/invito\/G[A-Z0-9]{5}$/);
    expect(a.ritualTime).toBe('20:30');
    expect(a.timezone).toBe('Europe/Rome');
  });

  it('joining completes the couple for both partners', async () => {
    const g = await makeUser('Giulia');
    const m = await makeUser('Marco');
    const c = await createCouple(g, NOW);
    const joined = await joinCouple(m, c.inviteDisplay.toLowerCase(), NOW);
    expect(joined.status).toBe('COMPLETE');
    expect(joined.partner?.firstName).toBe('Giulia');
    expect(joined.startedAt).toBe('2026-12-12');
    const seenByG = await getCoupleState(g, NOW);
    expect(seenByG?.partner?.firstName).toBe('Marco');
  });

  it('the person who was waiting is told their partner is here, and nobody else', async () => {
    const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
    const c = await createCouple(g, NOW);
    await joinCouple(m, c.inviteCode, NOW);
    const jobs = await testDb.pushJob.findMany();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      userId: g,
      kind: 'partner_joined',
      title: 'Marco è con te su Noidue',
    });
    // Coming back after leaving is told too, each time.
    await leaveCouple(m, new Date(NOW.getTime() + 60_000));
    await joinCouple(m, c.inviteCode, new Date(NOW.getTime() + 120_000));
    const again = await testDb.pushJob.findMany({ where: { kind: 'partner_joined' } });
    expect(again.map((j) => j.userId)).toEqual([g, g]);
  });

  it('COUPLE_FULL never reveals who is in the other couple', async () => {
    const [g, m, x] = [await makeUser('Giulia'), await makeUser('Marco'), await makeUser('Luca')];
    const c = await createCouple(g, NOW);
    await joinCouple(m, c.inviteCode, NOW);
    const err = await joinCouple(x, c.inviteCode, NOW).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CoupleError);
    expect((err as CoupleError).code).toBe('COUPLE_FULL');
    expect(JSON.stringify(err)).not.toMatch(/Giulia|Marco/);
  });

  it('refuses your own code, unknown codes and expired invites', async () => {
    const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
    const c = await createCouple(g, NOW);
    await expect(joinCouple(g, c.inviteCode, NOW)).rejects.toMatchObject({ code: 'OWN_INVITE' });
    await expect(joinCouple(m, 'ZZ999Z', NOW)).rejects.toMatchObject({ code: 'INVITE_NOT_FOUND' });
    const later = new Date(NOW.getTime() + 8 * 86_400_000);
    await expect(joinCouple(m, c.inviteCode, later)).rejects.toMatchObject({
      code: 'INVITE_EXPIRED',
    });
  });

  it('refuses a user already in a complete couple', async () => {
    const [g, m, s, t] = [
      await makeUser('Giulia'),
      await makeUser('Marco'),
      await makeUser('Sara'),
      await makeUser('Tom'),
    ];
    const c1 = await createCouple(g, NOW);
    await joinCouple(m, c1.inviteCode, NOW);
    const c2 = await createCouple(s, NOW);
    await expect(joinCouple(m, c2.inviteCode, NOW)).rejects.toMatchObject({
      code: 'ALREADY_IN_COUPLE',
    });
    expect(t).toBeTruthy();
  });

  it('a waiting user who joins another couple leaves their empty one', async () => {
    const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
    const cg = await createCouple(g, NOW);
    const cm = await createCouple(m, NOW);
    await joinCouple(m, cg.inviteCode, NOW);
    expect(await testDb.couple.findUnique({ where: { id: cm.id } })).toBeNull();
  });

  it('joining keeps the life projects typed while waiting: they move to the shared space', async () => {
    const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
    const cg = await createCouple(g, NOW);
    await createCouple(m, NOW);
    await saveOnboardingProjects(m, [
      { type: 'VIAGGIO', title: 'Viaggio', targetLabel: 'Giappone' },
    ]);
    const state = await joinCouple(m, cg.inviteCode, NOW);
    expect(state.projects.map((p) => p.title)).toEqual(['Viaggio']);
    expect(await testDb.lifeProject.count({ where: { coupleId: cg.id } })).toBe(1);
  });

  it('regenerating an invite gives a new code valid 7 more days', async () => {
    const g = await makeUser('Giulia');
    const c = await createCouple(g, NOW);
    const later = new Date(NOW.getTime() + 8 * 86_400_000);
    expect((await getCoupleState(g, later))?.inviteExpired).toBe(true);
    const r = await regenerateInvite(g, later);
    expect(r.inviteCode).not.toBe(c.inviteCode);
    expect(r.inviteExpired).toBe(false);
  });

  it('loadCoupleContext: NO_COUPLE then COUPLE_INCOMPLETE then the partner', async () => {
    const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
    await expect(loadCoupleContext(g)).rejects.toMatchObject({ code: 'NO_COUPLE' });
    const c = await createCouple(g, NOW);
    await expect(loadCoupleContext(g)).rejects.toMatchObject({ code: 'COUPLE_INCOMPLETE' });
    await joinCouple(m, c.inviteCode, NOW);
    const ctx = await loadCoupleContext(g);
    expect(ctx.partnerId).toBe(m);
    expect(ctx.couple.id).toBe(c.id);
  });

  it('two people joining the same code at once: one wins, the other gets COUPLE_FULL', async () => {
    const g = await makeUser('Giulia');
    const c = await createCouple(g, NOW);
    const [m, l] = await Promise.all([makeUser('Marco'), makeUser('Luca')]);
    const results = await Promise.allSettled([
      joinCouple(m, c.inviteCode, NOW),
      joinCouple(l, c.inviteCode, NOW),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const ko = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(ko).toHaveLength(1);
    expect(ko[0]!.reason).toMatchObject({ code: 'COUPLE_FULL' });
  });

  it('settings validate ritual time and time zone', async () => {
    const g = await makeUser('Giulia');
    await createCouple(g, NOW);
    await expect(updateSettings(g, { ritualTime: '25:00' })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    // After 23:30 the evening clock is quiet: the ritual push could never leave.
    await expect(updateSettings(g, { ritualTime: '23:45' })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(updateSettings(g, { timezone: 'Mars/Base' })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    const s = await updateSettings(g, { ritualTime: '21:15', timezone: 'Europe/Paris' }, NOW);
    expect(s.ritualTime).toBe('21:15');
    expect(s.timezone).toBe('Europe/Paris');
  });

  it('a new ritual time after tonight’s question starts tomorrow; Marco hears the last change once', async () => {
    const { g, m } = await paired();
    const late = await updateSettings(g, { ritualTime: '21:00' }, rome('20:45'));
    expect(late).toMatchObject({ ritualTime: '21:00', ritualTimeFromTomorrow: true });
    await updateSettings(g, { ritualTime: '21:30' }, rome('20:46'));
    const tonight = await buildToday(m, rome('20:50'));
    expect(tonight).toMatchObject({ phase: 'EVENING', ritualTime: '20:30' });

    const tomorrow = rome('21:00', '2026-12-16');
    expect(await buildToday(m, tomorrow)).toMatchObject({ phase: 'MORNING', ritualTime: '21:30' });
    expect((await getCoupleState(g, tomorrow))?.ritualTimeFromTomorrow).toBe(false);

    const jobs = await testDb.pushJob.findMany({ where: { kind: 'ritual_time' } });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      userId: m,
      title: 'Giulia ha spostato la domanda della sera',
      body: 'Da domani alle 21:30.',
    });
    expect(jobs[0]!.scheduledAt.getTime()).toBeGreaterThan(rome('20:46').getTime());
  });

  it('a new ritual time before the question counts from tonight; the same time tells no one', async () => {
    const { g, m } = await paired();
    const s = await updateSettings(g, { ritualTime: '21:30' }, rome('19:00'));
    expect(s.ritualTimeFromTomorrow).toBe(false);
    expect((await buildToday(m, rome('21:00'))).phase).toBe('MORNING');
    expect((await buildToday(m, rome('21:31'))).phase).toBe('EVENING');
    await updateSettings(m, { ritualTime: '21:30' }, rome('19:05'));
    const jobs = await testDb.pushJob.findMany({ where: { kind: 'ritual_time' } });
    expect(jobs.map((j) => [j.userId, j.body])).toEqual([[m, 'Da stasera alle 21:30.']]);
  });

  it('« Insieme da » and city: a real past day, a short city', async () => {
    const { g } = await paired();
    const s = await updateSettings(g, { since: '2025-08-07', city: '  Firenze ' }, rome('12:00'));
    expect(s).toMatchObject({ since: '2025-08-07', city: 'Firenze' });
    for (const bad of [
      { since: '2026-02-30' },
      { since: '2026-12-16' },
      { since: '07/08/2025' },
      { city: 'x'.repeat(41) },
    ]) {
      await expect(updateSettings(g, bad, rome('12:00'))).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
    }
    const cleared = await updateSettings(g, { since: null, city: '' }, rome('12:00'));
    expect(cleared).toMatchObject({ since: null, city: null });
  });

  it('a save removes the projects it names; Altro needs a title', async () => {
    const g = await makeUser('Giulia');
    await createCouple(g, NOW);
    await expect(saveOnboardingProjects(g, [{ type: 'ALTRO', title: '' }])).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    const first = await saveOnboardingProjects(g, [
      {
        type: 'MATRIMONIO',
        title: 'Matrimonio',
        targetLabel: 'Siena, 2028',
        firstStep: 'Scegliere la data',
      },
      { type: 'VIAGGIO', title: 'Viaggio' },
    ]);
    const kept = await saveOnboardingProjects(g, [{ type: 'CASA', title: 'Casa' }]);
    expect(kept.projects.map((p) => p.type).sort()).toEqual(['CASA', 'MATRIMONIO', 'VIAGGIO']);
    const s = await saveOnboardingProjects(
      g,
      [{ type: 'CASA', title: 'Casa' }],
      first.projects.map((p) => p.id),
    );
    expect(s.projects.map((p) => p.type)).toEqual(['CASA']);
  });
});

describe('withSerializableRetry', () => {
  const conflict = () =>
    new Prisma.PrismaClientKnownRequestError('conflict', { code: 'P2034', clientVersion: 'x' });

  it('several couples joining at the same moment: keeps trying until its turn comes', async () => {
    let tries = 0;
    const r = await withSerializableRetry(async () => {
      if (++tries < 7) throw conflict();
      return 'joined';
    });
    expect(r).toBe('joined');
  });

  it('two people blocking each other (a deadlock, which Prisma does not name): tries again', async () => {
    let tries = 0;
    const r = await withSerializableRetry(async () => {
      if (++tries < 3)
        throw new Prisma.PrismaClientUnknownRequestError(
          'ConnectorError(ConnectorError { user_facing_error: None, kind: QueryError(PostgresError { code: "40P01", message: "deadlock detected" }) })',
          { clientVersion: 'x' },
        );
      return 'left';
    });
    expect(r).toBe('left');
    expect(tries).toBe(3);
  });

  it('gives up in the end, and lets any other error through at once', async () => {
    let tries = 0;
    await expect(
      withSerializableRetry(async () => {
        tries++;
        throw conflict();
      }, 3),
    ).rejects.toMatchObject({ code: 'P2034' });
    expect(tries).toBe(3);
    tries = 0;
    await expect(
      withSerializableRetry(async () => {
        tries++;
        throw new CoupleError('COUPLE_FULL');
      }),
    ).rejects.toMatchObject({ code: 'COUPLE_FULL' });
    expect(tries).toBe(1);
  });
});

describe('describeDb guard', () => {
  it('runs (or skips) the DB suite depending on NOIDUE_TEST_DATABASE_URL', () => {
    expect(typeof describeDb).toBe('function');
  });
});
