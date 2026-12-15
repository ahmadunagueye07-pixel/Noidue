import { expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { createCouple, joinCouple } from './couple';
import { sealAnswer, buildToday } from './ritual';
import { androidChannelFor, drainPushJobs, reminderTimeFor, runRitualTick } from './push-delivery';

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
  await testDb.couple.update({ where: { id: c.id }, data: { ritualTime } });
  return { g, m, id: c.id };
}

const rome = (hhmm: string) => new Date(`2026-12-15T${hhmm}:00+01:00`);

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

  it('ignores couples still waiting for a partner', async () => {
    const g = await makeUser('Giulia');
    await createCouple(g, rome('10:00'));
    expect(await runRitualTick({ now: rome('20:31') })).toEqual({ ritual: 0, reminder: 0 });
  });
});

describeDb('drainPushJobs', () => {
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
      data: { userId: m, kind: 'ti_penso', title: 't', body: 'b', dedupeKey: 'k1' },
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
      data: { userId: m, kind: 'ti_penso', title: 't', body: 'b', dedupeKey: 'k2' },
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
      data: { userId: m, kind: 'ti_penso', title: 't', body: 'b', dedupeKey: 'k3' },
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
