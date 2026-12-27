import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { POST as postCouple } from './route';
import { POST as postJoin } from './join/route';
import { GET as getToday } from './today/route';
import { POST as postAnswer } from './answers/route';
import { GET as getHearts } from './hearts/route';
import { GET as getHeart } from './hearts/[week]/route';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-12T19:47:00Z')); // a Saturday, 20:47 in Rome
});
afterEach(() => vi.useRealTimers());

async function pair(): Promise<[string, string]> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
  await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
  return [g, m];
}
const list = (id: string | null, query = '') =>
  getHearts(asUser(id, 'GET', `/api/couple/hearts${query}`));
const one = (id: string | null, week: string) =>
  getHeart(asUser(id, 'GET', `/api/couple/hearts/${week}`), {
    params: Promise.resolve({ week }),
  });

describeDb('hearts routes', () => {
  it('needs a session, and two people', async () => {
    expect((await list(null)).status).toBe(401);
    expect((await one(null, '2026-12-07')).status).toBe(401);
    const alone = await makeUser('Giulia');
    await postCouple(asUser(alone, 'POST', '/api/couple'));
    expect((await list(alone)).status).toBe(409);
    expect((await one(alone, '2026-12-07')).status).toBe(409);
  });

  it('gives this week to both, never kept by a cache in between', async () => {
    const [g, m] = await pair();
    const { day } = await (await getToday(asUser(g, 'GET', '/api/couple/today'))).json();
    await postAnswer(
      asUser(g, 'POST', '/api/couple/answers', {
        day,
        text: 'SEGRETO-GIULIA',
        clientId: crypto.randomUUID(),
      }),
    );
    for (const res of [await list(m), await one(m, '2026-12-07')]) {
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      const raw = await res.text();
      expect(raw).not.toContain('SEGRETO-GIULIA');
      const days = JSON.parse(raw).days ?? JSON.parse(raw).items[0].days;
      expect(days[5]).toMatchObject({ day, left: { crossed: true }, right: { crossed: false } });
    }
  });

  it('refuses what is not a week of theirs', async () => {
    const [g] = await pair();
    expect((await one(g, '2026-12-08')).status).toBe(400);
    expect((await one(g, "'; DROP TABLE")).status).toBe(400);
    expect((await one(g, '2026-12-14')).status).toBe(400);
    expect((await one(g, '2026-11-30')).status).toBe(404);
    expect(await (await list(g, '?cursor=2026-12-07')).json()).toMatchObject({
      items: [],
      nextCursor: null,
      total: 1,
    });
  });
});
