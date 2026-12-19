import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { POST as postCouple } from './route';
import { POST as postJoin } from './join/route';
import { GET as getGames } from './games/route';
import { POST as postPlayed } from './games/played/route';
import { POST as postSfida } from './games/sfida/route';
import { GET as getCasa, POST as postCasa } from './games/casa/route';
import { POST as postPick } from './games/casa/pick/route';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T19:47:00Z')); // Monday, 20:47 in Rome
});
afterEach(() => vi.useRealTimers());

async function pair(): Promise<[string, string]> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
  await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
  return [g, m];
}

describeDb('games routes', () => {
  it('catalogue, played, Premium refused, sfida', async () => {
    const [g] = await pair();
    const res = await getGames(asUser(g, 'GET', '/api/couple/games'));
    expect(res.status).toBe(200);
    expect((await res.json()).games).toHaveLength(10);
    const ok = await postPlayed(
      asUser(g, 'POST', '/api/couple/games/played', { gameId: 'verita' }),
    );
    expect((await ok.json()).playedToday).toEqual(['verita']);
    const locked = await postPlayed(
      asUser(g, 'POST', '/api/couple/games/played', { gameId: 'desideri' }),
    );
    expect(locked.status).toBe(403);
    expect(await locked.json()).toEqual({ error: 'PREMIUM_REQUIRED' });
    expect((await postPlayed(asUser(g, 'POST', '/api/couple/games/played', {}))).status).toBe(400);
    const sf = await postSfida(asUser(g, 'POST', '/api/couple/games/sfida'));
    expect((await sf.json()).sfida.days).toEqual(['2026-12-14']);
  });

  it('Casa dei sogni over HTTP: sealed until both chose', async () => {
    const [g, m] = await pair();
    expect(await (await getCasa(asUser(g, 'GET', '/api/couple/games/casa'))).json()).toBeNull();
    const s = await (await postCasa(asUser(g, 'POST', '/api/couple/games/casa'))).json();
    await postPick(
      asUser(g, 'POST', '/api/couple/games/casa/pick', { sessionId: s.id, round: 0, choice: 2 }),
    );
    const seen = await (await getCasa(asUser(m, 'GET', '/api/couple/games/casa'))).json();
    expect(seen.picks[0]).toEqual({ mine: null, partnerPicked: true });
    const order = await postPick(
      asUser(m, 'POST', '/api/couple/games/casa/pick', { sessionId: s.id, round: 2, choice: 0 }),
    );
    expect(order.status).toBe(409);
    const bad = await postPick(
      asUser(m, 'POST', '/api/couple/games/casa/pick', { sessionId: 'x', round: 0, choice: 0 }),
    );
    expect(bad.status).toBe(404);
  });
});
