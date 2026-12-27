import { beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';

vi.mock('./admin/alerts', () => ({ noteAlert: vi.fn(async () => undefined) }));

import { noteAlert } from './admin/alerts';
import { createCouple, joinCouple, updateSettings } from './couple';
import { addDays } from './day';
import { sealAnswer, buildToday } from './ritual';
import {
  androidChannelFor,
  drainPushJobs,
  purgeOldPushJobs,
  reminderTimeFor,
  runMorningTick,
  runRitualTick,
} from './push-delivery';

const TOKEN = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]';

async function pair(
  at: Date,
  ritualTime = '20:30',
  names: [string, string] = ['Giulia', 'Marco'],
): Promise<{ g: string; m: string; id: string }> {
  const [g, m] = [await makeUser(names[0]), await makeUser(names[1])];
  await testDb.user.updateMany({ data: { pushToken: TOKEN } });
  const c = await createCouple(g, at);
  await joinCouple(m, c.inviteCode, at);
  await testDb.pushJob.deleteMany(); // « è con te su Noidue »: tested in couple.test.ts
  await testDb.couple.update({ where: { id: c.id }, data: { ritualTime } });
  return { g, m, id: c.id };
}

const rome = (hhmm: string, day = '2026-12-15') => new Date(`${day}T${hhmm}:00+01:00`);

function expoOk(n: number) {
  return vi.fn(
    async () =>
      new Response(JSON.stringify({ data: Array.from({ length: n }, () => ({ status: 'ok' })) })),
  );
}

/** Expo answers « ok » for every message it receives. */
function expoEcho() {
  return vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const msgs = JSON.parse(String(init?.body)) as unknown[];
    return new Response(JSON.stringify({ data: msgs.map(() => ({ status: 'ok' })) }));
  });
}

it('reminder: 22:30, but never sooner than an hour after the ritual', () => {
  expect(reminderTimeFor('20:30')).toBe('22:30');
  expect(reminderTimeFor('21:30')).toBe('22:30');
  expect(reminderTimeFor('22:00')).toBe('23:00');
  expect(reminderTimeFor('22:45')).toBe('23:45');
  expect(reminderTimeFor('23:15')).toBe('24:15');
});

it('Android channel: the evening on « rituale », the gestures between you on « coppia »', () => {
  expect(androidChannelFor('ritual')).toBe('rituale');
  expect(androidChannelFor('partner_answered')).toBe('rituale');
  expect(androidChannelFor('flame_risk')).toBe('rituale');
  expect(androidChannelFor('ti_penso')).toBe('coppia');
  expect(androidChannelFor('partner_mood')).toBe('coppia');
});

describeDb('runRitualTick', () => {
  it('a late ritual (22:45) gets its question alone: no reminder in the same evening', async () => {
    await pair(rome('10:00'), '22:45');
    expect(await runRitualTick({ now: rome('22:46') })).toEqual({ ritual: 2, reminder: 0 });
    expect((await runRitualTick({ now: rome('23:21') })).reminder).toBe(0);
    expect(
      await testDb.pushJob.count({ where: { kind: { in: ['reminder', 'flame_risk'] } } }),
    ).toBe(0);
  });

  it('ritual at 22:00: the reminder waits an hour (23:00), not 22:30', async () => {
    await pair(rome('10:00'), '22:00');
    expect((await runRitualTick({ now: rome('22:01') })).ritual).toBe(2);
    expect((await runRitualTick({ now: rome('22:31') })).reminder).toBe(0);
    expect((await runRitualTick({ now: rome('23:01') })).reminder).toBe(2);
  });

  it('nothing before the ritual time, both partners at 20:31, never twice', async () => {
    await pair(rome('10:00'));
    expect((await runRitualTick({ now: rome('20:29') })).ritual).toBe(0);
    expect((await runRitualTick({ now: rome('20:31') })).ritual).toBe(2);
    expect((await runRitualTick({ now: rome('20:36') })).ritual).toBe(0);
    expect(await testDb.pushJob.count({ where: { kind: 'ritual' } })).toBe(2);
  });

  it('each couple follows its own time zone', async () => {
    const rome1 = await pair(rome('10:00'));
    const ny = await pair(rome('10:00'), '20:30', ['Sara', 'Luca']);
    await testDb.couple.update({ where: { id: ny.id }, data: { timezone: 'America/New_York' } });
    // 20:31 in Rome is 14:31 in New York: only the Roman couple is called.
    expect((await runRitualTick({ now: rome('20:31') })).ritual).toBe(2);
    const users = (await testDb.pushJob.findMany({ where: { kind: 'ritual' } })).map(
      (j) => j.userId,
    );
    expect(users.sort()).toEqual([rome1.g, rome1.m].sort());
  });

  it('follows the couple’s own ritual time', async () => {
    await pair(rome('10:00'), '21:15');
    expect((await runRitualTick({ now: rome('21:00') })).ritual).toBe(0);
    expect((await runRitualTick({ now: rome('21:16') })).ritual).toBe(2);
  });

  it('22:31 reminds only who has not answered, named after the one waiting; nothing after 23:30', async () => {
    const { g, m } = await pair(rome('10:00'));
    await buildToday(g, rome('20:40'));
    await sealAnswer(
      g,
      { day: '2026-12-15', text: 'fatto', clientId: crypto.randomUUID() },
      rome('20:45'),
    );
    expect((await runRitualTick({ now: rome('22:31') })).reminder).toBe(1);
    const r = await testDb.pushJob.findFirstOrThrow({
      where: { dedupeKey: { startsWith: 'reminder:' } },
    });
    expect(r.userId).toBe(m);
    expect(r.title).toBe('Giulia ti aspetta');
    expect((await runRitualTick({ now: rome('22:40') })).reminder).toBe(0);
    await testDb.pushJob.deleteMany({ where: { dedupeKey: { startsWith: 'reminder:' } } });
    expect((await runRitualTick({ now: rome('23:31') })).reminder).toBe(0);
  });

  it('when neither answered, one combined flame reminder each', async () => {
    await pair(rome('10:00'));
    expect((await runRitualTick({ now: rome('22:35') })).reminder).toBe(2);
    const titles = (
      await testDb.pushJob.findMany({ where: { dedupeKey: { startsWith: 'reminder:' } } })
    ).map((j) => j.title);
    expect(titles).toEqual(['La fiamma vi aspetta', 'La fiamma vi aspetta']);
  });

  it('who has answered is not called; the partner has just heard « Tocca a te »', async () => {
    const { g, m } = await pair(rome('10:00'));
    await sealAnswer(
      g,
      { day: '2026-12-15', text: 'fatto', clientId: crypto.randomUUID() },
      rome('20:31'),
    );
    expect(await runRitualTick({ now: rome('20:35') })).toEqual({ ritual: 0, reminder: 0 });
    const jobs = await testDb.pushJob.findMany();
    expect(jobs.map((j) => [j.userId, j.kind])).toEqual([[m, 'partner_answered']]);
  });

  it('the evening call names the partner and changes from one evening to the next', async () => {
    const { g } = await pair(rome('10:00'));
    const heard: string[] = [];
    for (let i = 0; i < 7; i++) {
      await testDb.pushJob.deleteMany();
      const day = addDays('2026-12-15', i);
      expect((await runRitualTick({ now: rome('20:31', day) })).ritual).toBe(2);
      const j = await testDb.pushJob.findFirstOrThrow({ where: { userId: g, kind: 'ritual' } });
      expect(`${j.title} ${j.body}`).not.toMatch(/[{}]|Giulia/);
      heard.push(`${j.title} ${j.body}`);
    }
    expect(new Set(heard).size).toBe(7);
    expect(heard.some((h) => h.includes('Marco'))).toBe(true);
  });

  it('a couple on a break hears less and less, and the daily call comes back with them', async () => {
    const { g, id } = await pair(rome('10:00', '2026-11-01'));
    const heard: number[] = [];
    for (let i = 0; i <= 44; i++) {
      const day = addDays('2026-11-01', i);
      const r = await runRitualTick({ now: rome('22:35', day) });
      if (r.ritual) heard.push(i);
      // « La fiamma vi aspetta » on the first evenings only.
      expect(r.reminder, day).toBe(i <= 3 ? 2 : 0);
    }
    expect(heard).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 14, 21, 28]);
    // Nobody comes: no question of the catalogue is spent for nothing.
    expect(await testDb.dailyQuestion.count()).toBe(11);

    await testDb.dayRecord.create({
      data: { coupleId: id, day: '2026-12-15', presentUserIds: [g], answeredUserIds: [] },
    });
    // Giulia is back: she is called again. Marco is not, until he hears from her.
    expect(await runRitualTick({ now: rome('22:35', '2026-12-16') })).toEqual({
      ritual: 1,
      reminder: 0,
    });
    await sealAnswer(
      g,
      { day: '2026-12-16', text: 'eccomi', clientId: crypto.randomUUID() },
      rome('22:40', '2026-12-16'),
    );
    expect((await runRitualTick({ now: rome('22:45', '2026-12-16') })).reminder).toBe(0);
    expect(await testDb.pushJob.count({ where: { kind: 'partner_answered' } })).toBe(1);
  });

  it('the late reminder is for who answers these evenings, or is awaited', async () => {
    const { g, m } = await pair(rome('10:00', '2026-12-05'));
    const seal = (userId: string, day: string) =>
      sealAnswer(userId, { day, text: 'fatto', clientId: crypto.randomUUID() }, rome('21:00', day));
    await seal(g, '2026-12-08');
    await seal(m, '2026-12-08');
    expect((await runRitualTick({ now: rome('22:35', '2026-12-11') })).reminder).toBe(2);
    expect((await runRitualTick({ now: rome('22:35', '2026-12-12') })).reminder).toBe(0);
    // Four evenings later, one of them answers: the other is reminded.
    await seal(g, '2026-12-13');
    expect((await runRitualTick({ now: rome('22:35', '2026-12-13') })).reminder).toBe(1);
  });

  it('a time changed after tonight’s question: tonight at 20:30, tomorrow at 21:30', async () => {
    const { g } = await pair(rome('10:00'));
    expect((await runRitualTick({ now: rome('20:31') })).ritual).toBe(2);
    await updateSettings(g, { ritualTime: '21:30' }, rome('20:45'));
    expect((await runRitualTick({ now: rome('21:31') })).ritual).toBe(0);
    expect((await runRitualTick({ now: rome('20:31', '2026-12-16') })).ritual).toBe(0);
    expect((await runRitualTick({ now: rome('21:31', '2026-12-16') })).ritual).toBe(2);
  });

  it('a later time chosen before the question: tonight already at the new time', async () => {
    const { g } = await pair(rome('10:00'));
    await updateSettings(g, { ritualTime: '21:30' }, rome('19:00'));
    expect((await runRitualTick({ now: rome('20:31') })).ritual).toBe(0);
    expect((await runRitualTick({ now: rome('21:31') })).ritual).toBe(2);
  });

  it('ignores couples still waiting for a partner', async () => {
    const g = await makeUser('Giulia');
    await createCouple(g, rome('10:00'));
    expect(await runRitualTick({ now: rome('20:31') })).toEqual({ ritual: 0, reminder: 0 });
  });
});

describeDb('drainPushJobs', () => {
  it('« Avvisi » off: the job is SKIPPED and never reaches Expo', async () => {
    const { m } = await pair(rome('10:00'));
    await testDb.user.update({ where: { id: m }, data: { notificationsEnabled: false } });
    await runRitualTick({ now: rome('20:31') });
    const fetch = expoEcho();
    await drainPushJobs({ fetch, now: rome('20:32') });
    expect(fetch).toHaveBeenCalledTimes(1);
    const msgs = JSON.parse(String(fetch.mock.calls[0]![1]?.body)) as unknown[];
    expect(msgs).toHaveLength(1);
    const job = await testDb.pushJob.findFirstOrThrow({ where: { userId: m } });
    expect(job).toMatchObject({ status: 'SKIPPED', lastError: 'DISABLED' });
  });

  it('two drains at the very same instant never send a notification twice', async () => {
    await pair(rome('10:00'));
    await pair(rome('10:00'), '20:30', ['Sara', 'Luca']);
    await runRitualTick({ now: rome('20:31') }); // 4 ritual pushes
    const [a, b] = [expoEcho(), expoEcho()];
    const now = rome('20:32');
    const [ra, rb] = await Promise.all([
      drainPushJobs({ fetch: a, now }),
      drainPushJobs({ fetch: b, now }),
    ]);
    expect(ra.sent + rb.sent).toBe(4);
    const sentTo = [...a.mock.calls, ...b.mock.calls].flatMap(
      (c) => JSON.parse(String((c[1] as RequestInit).body)) as { title: string }[],
    );
    expect(sentTo).toHaveLength(4);
    expect(await testDb.pushJob.count({ where: { status: 'SENT' } })).toBe(4);
  });

  it('Android: each message names the channel the app created', async () => {
    await pair(rome('10:00'));
    await runRitualTick({ now: rome('20:31') });
    const fetch = expoEcho();
    await drainPushJobs({ fetch, now: rome('20:32') });
    const msgs = JSON.parse(String((fetch.mock.calls[0]![1] as RequestInit).body)) as {
      channelId: string;
    }[];
    expect(msgs.map((m) => m.channelId)).toEqual(['rituale', 'rituale']);
  });

  it('sends to Expo without any answer text and marks jobs SENT', async () => {
    const { g } = await pair(rome('10:00'));
    await buildToday(g, rome('20:40'));
    await sealAnswer(
      g,
      { day: '2026-12-15', text: 'TESTO-SEGRETO', clientId: crypto.randomUUID() },
      rome('20:45'),
    );
    const fetch = expoOk(1);
    const r = await drainPushJobs({ fetch, now: rome('20:46') });
    expect(r.sent).toBe(1);
    const call = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe('https://exp.host/--/api/v2/push/send');
    expect(String(call[1].body)).not.toContain('TESTO-SEGRETO');
    expect(JSON.parse(String(call[1].body))[0]).toMatchObject({
      to: TOKEN,
      title: 'Giulia ha risposto',
    });
    expect(await testDb.pushJob.count({ where: { status: 'SENT' } })).toBe(1);
  });

  it('forgets a token Expo reports as DeviceNotRegistered', async () => {
    const { g, m } = await pair(rome('10:00'));
    await testDb.pushJob.create({
      data: {
        userId: m,
        kind: 'ti_penso',
        title: 't',
        body: 'b',
        dedupeKey: 'k1',
        scheduledAt: rome('20:45'),
      },
    });
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }],
          }),
        ),
    );
    await drainPushJobs({ fetch, now: rome('20:46') });
    expect((await testDb.user.findUniqueOrThrow({ where: { id: m } })).pushToken).toBeNull();
    expect((await testDb.pushJob.findUniqueOrThrow({ where: { dedupeKey: 'k1' } })).status).toBe(
      'SENT',
    );
    expect(g).toBeTruthy();
  });

  it('a user without a token: job closed without calling Expo', async () => {
    const { m } = await pair(rome('10:00'));
    await testDb.user.update({ where: { id: m }, data: { pushToken: null } });
    await testDb.pushJob.create({
      data: {
        userId: m,
        kind: 'ti_penso',
        title: 't',
        body: 'b',
        dedupeKey: 'k2',
        scheduledAt: rome('20:45'),
      },
    });
    const fetch = expoOk(0);
    await drainPushJobs({ fetch, now: rome('20:46') });
    expect(fetch).not.toHaveBeenCalled();
    expect((await testDb.pushJob.findUniqueOrThrow({ where: { dedupeKey: 'k2' } })).status).toBe(
      'SENT',
    );
  });

  it('retries on network failure, then gives up after 5 attempts', async () => {
    const { m } = await pair(rome('10:00'));
    await testDb.pushJob.create({
      data: {
        userId: m,
        kind: 'ti_penso',
        title: 't',
        body: 'b',
        dedupeKey: 'k3',
        scheduledAt: rome('20:45'),
      },
    });
    const fetch = vi.fn(async () => {
      throw new Error('offline');
    });
    let t = rome('20:46').getTime();
    for (let i = 0; i < 5; i++) {
      await drainPushJobs({ fetch, now: new Date(t) });
      t += 3_600_000;
    }
    const job = await testDb.pushJob.findUniqueOrThrow({ where: { dedupeKey: 'k3' } });
    expect(job.status).toBe('DEAD');
    expect(job.attempts).toBe(5);
  });
});

describeDb('the time the evening question was meant to leave', () => {
  const due = async (day: string) => {
    const jobs = await testDb.pushJob.findMany({ where: { kind: 'ritual' } });
    return jobs.filter((j) => j.dedupeKey.includes(day)).map((j) => j.dueAt?.toISOString());
  };

  it('is the time of the couple, however late the clock comes by', async () => {
    await pair(rome('10:00'));
    await runRitualTick({ now: rome('20:44') });
    expect(await due('2026-12-15')).toEqual(Array(2).fill('2026-12-15T19:30:00.000Z'));
  });

  it('follows the clocks when they change', async () => {
    await pair(new Date('2027-03-27T10:00:00+01:00'));
    await runRitualTick({ now: new Date('2027-03-28T20:31:00+02:00') });
    expect(await due('2027-03-28')).toEqual(Array(2).fill('2027-03-28T18:30:00.000Z'));
  });

  it('a couple who meets after its time: from the moment they are two', async () => {
    await pair(rome('21:12'));
    await runRitualTick({ now: rome('21:15') });
    expect(await due('2026-12-15')).toEqual(Array(2).fill('2026-12-15T20:12:00.000Z'));
  });

  it('only the evening question has one', async () => {
    const { g } = await pair(rome('10:00'));
    await sealAnswer(
      g,
      { day: '2026-12-15', text: 'ciao', clientId: crypto.randomUUID() },
      rome('20:45'),
    ).catch(() => undefined);
    await testDb.user.update({ where: { id: g }, data: { morningMoodTime: '08:00' } });
    await runMorningTick({ now: rome('08:01', '2026-12-16') });
    const others = await testDb.pushJob.findMany({ where: { kind: { not: 'ritual' } } });
    expect(others.length).toBeGreaterThan(0);
    expect(others.every((j) => j.dueAt === null)).toBe(true);
  });
});

describeDb('what goes wrong on the way is told to the owner', () => {
  beforeEach(() => vi.mocked(noteAlert).mockClear());
  const told = () => vi.mocked(noteAlert).mock.calls;

  it('on time, or a few minutes late: nothing', async () => {
    await pair(rome('10:00'));
    await runRitualTick({ now: rome('20:35') });
    await drainPushJobs({ fetch: expoEcho(), now: rome('20:35') });
    await new Promise((r) => setTimeout(r, 20));
    expect(told()).toEqual([]);
  });

  it('more than five minutes late: how long, for whom', async () => {
    const one = await pair(rome('10:00'));
    const two = await pair(rome('10:00'), '20:30', ['Sara', 'Luca']);
    await runRitualTick({ now: rome('20:36') });
    const now = rome('20:41');
    await drainPushJobs({ fetch: expoEcho(), now });
    await vi.waitFor(() => expect(told()).toHaveLength(1));
    expect(told()[0]).toEqual([
      'late',
      { minutes: 11 },
      { coupleIds: expect.arrayContaining([one.id, two.id]), times: 4, now },
    ]);
  });

  it('a phone without notifications is never late', async () => {
    await pair(rome('10:00'));
    await testDb.user.updateMany({ data: { pushToken: null } });
    await runRitualTick({ now: rome('20:50') });
    await drainPushJobs({ fetch: expoEcho(), now: rome('20:50') });
    await new Promise((r) => setTimeout(r, 20));
    expect(told()).toEqual([]);
  });

  it('Expo does not answer: why, in one word of ours', async () => {
    const reasons: [() => Promise<Response>, string][] = [
      [() => Promise.resolve(new Response('<html>Giulia</html>', { status: 502 })), 'HTTP_502'],
      [() => Promise.reject(new DOMException('slow', 'TimeoutError')), 'TIMEOUT'],
      [() => Promise.reject(new TypeError('fetch failed')), 'NETWORK'],
      [() => Promise.resolve(new Response('<html>Giulia</html>')), 'BAD_ANSWER'],
    ];
    await pair(rome('10:00'));
    await runRitualTick({ now: rome('20:31') });
    for (const [answer, code] of reasons) {
      vi.mocked(noteAlert).mockClear();
      await testDb.pushJob.updateMany({ data: { status: 'PENDING', attempts: 0 } });
      const now = rome('20:32');
      await testDb.pushJob.updateMany({ data: { scheduledAt: now } });
      await drainPushJobs({ fetch: vi.fn(answer), now });
      await vi.waitFor(() => expect(told()).toHaveLength(1));
      expect(told()[0]).toEqual(['push', { code }, { times: 2, now }]);
    }
  });

  it('Expo refuses one notification of the two', async () => {
    await pair(rome('10:00'));
    await runRitualTick({ now: rome('20:31') });
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [
              { status: 'ok' },
              { status: 'error', message: 'Giulia…', details: { error: 'InvalidCredentials' } },
            ],
          }),
        ),
    );
    const now = rome('20:32');
    await drainPushJobs({ fetch, now });
    await vi.waitFor(() => expect(told()).toHaveLength(1));
    expect(told()[0]).toEqual(['push', { code: 'InvalidCredentials' }, { times: 1, now }]);
  });

  it('given up after five tries: said once, as lost', async () => {
    await pair(rome('10:00'));
    await runRitualTick({ now: rome('20:31') });
    await testDb.pushJob.updateMany({ data: { attempts: 4 } });
    const now = rome('20:32');
    await drainPushJobs({ fetch: vi.fn(() => Promise.reject(new TypeError('fetch failed'))), now });
    await vi.waitFor(() => expect(told()).toHaveLength(2));
    expect(told()).toEqual([
      ['push', { code: 'NETWORK' }, { times: 2, now }],
      ['lost', {}, { times: 2, now }],
    ]);
  });
});

describeDb('runMorningTick', () => {
  it('once at the chosen time, named after the partner; not after a mood; not past the hour', async () => {
    const { g, id } = await pair(rome('07:00'));
    await testDb.user.update({ where: { id: g }, data: { morningMoodTime: '08:00' } });
    expect(await runMorningTick({ now: rome('07:59') })).toEqual({ morning: 0 });
    expect(await runMorningTick({ now: rome('08:01') })).toEqual({ morning: 1 });
    expect(await runMorningTick({ now: rome('08:06') })).toEqual({ morning: 0 });
    const job = await testDb.pushJob.findFirstOrThrow({ where: { kind: 'morning_mood' } });
    expect(job).toMatchObject({
      userId: g,
      title: 'Che tempo fa, stamattina?',
      body: 'Scegli il tuo meteo: Marco lo vedrà nel vostro cielo.',
    });
    await testDb.mood.create({
      data: { coupleId: id, userId: g, day: '2026-12-16', value: 'SERENO', clientId: 'c1' },
    });
    expect(await runMorningTick({ now: rome('08:01', '2026-12-16') })).toEqual({ morning: 0 });
    expect(await runMorningTick({ now: rome('09:01', '2026-12-17') })).toEqual({ morning: 0 });
  });

  it('pauses after a week without a sign, and comes back with the first one', async () => {
    const { g, id } = await pair(rome('07:00', '2026-12-01'));
    await testDb.user.update({ where: { id: g }, data: { morningMoodTime: '08:00' } });
    expect(await runMorningTick({ now: rome('08:01', '2026-12-08') })).toEqual({ morning: 1 });
    expect(await runMorningTick({ now: rome('08:01', '2026-12-09') })).toEqual({ morning: 0 });
    await testDb.dayRecord.create({
      data: { coupleId: id, day: '2026-12-09', presentUserIds: [g], answeredUserIds: [] },
    });
    expect(await runMorningTick({ now: rome('08:01', '2026-12-10') })).toEqual({ morning: 1 });
  });

  it('nothing with « Avvisi » off, nor without a partner', async () => {
    const { g } = await pair(rome('07:00'));
    await testDb.user.update({
      where: { id: g },
      data: { morningMoodTime: '08:00', notificationsEnabled: false },
    });
    expect(await runMorningTick({ now: rome('08:01') })).toEqual({ morning: 0 });
    const sara = await makeUser('Sara');
    await createCouple(sara, rome('07:00'));
    await testDb.user.update({ where: { id: sara }, data: { morningMoodTime: '08:00' } });
    expect(await runMorningTick({ now: rome('08:01') })).toEqual({ morning: 0 });
  });
});

describeDb('purgeOldPushJobs', () => {
  it('forgets notifications handled more than 30 days ago, never the ones still to send', async () => {
    const u = await makeUser('Giulia');
    const job = (dedupeKey: string, status: string, scheduledAt: Date) =>
      testDb.pushJob.create({
        data: { userId: u, kind: 'ritual', title: 't', body: 'b', dedupeKey, status, scheduledAt },
      });
    await job('sent-old', 'SENT', rome('20:30', '2026-11-14'));
    await job('skipped-old', 'SKIPPED', rome('20:30', '2026-11-14'));
    await job('dead-old', 'DEAD', rome('20:30', '2026-11-14'));
    await job('pending-old', 'PENDING', rome('20:30', '2026-11-14'));
    await job('sent-recent', 'SENT', rome('20:30', '2026-11-16'));

    expect(await purgeOldPushJobs(rome('21:00'))).toBe(3);
    const left = await testDb.pushJob.findMany({ select: { dedupeKey: true } });
    expect(left.map((j) => j.dedupeKey).sort()).toEqual(['pending-old', 'sent-recent']);
  });
});
