import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { POST as postCouple } from './route';
import { POST as postJoin } from './join/route';
import { GET as getGames } from './games/route';
import { POST as postSfida } from './games/sfida/route';
import { POST as postStart } from './games/partite/route';
import { GET as getPartita } from './games/partite/[id]/route';
import { POST as postParte } from './games/partite/[id]/parte/route';
import { POST as postScelta } from './games/partite/[id]/scelta/route';
import { POST as postVista } from './games/partite/[id]/vista/route';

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

const PARTITE = '/api/couple/games/partite';
const start = (user: string, body: object) => postStart(asUser(user, 'POST', PARTITE, body));
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const parte = (user: string, id: string, body: object) =>
  postParte(asUser(user, 'POST', `${PARTITE}/${id}/parte`, body), params(id));

describeDb('games routes', () => {
  it('catalogue and sfida', async () => {
    const [g] = await pair();
    const res = await getGames(asUser(g, 'GET', '/api/couple/games'));
    expect(res.status).toBe(200);
    expect((await res.json()).games).toHaveLength(10);
    const sf = await postSfida(asUser(g, 'POST', '/api/couple/games/sfida'));
    expect((await sf.json()).sfida.days).toEqual(['2026-12-14']);
  });

  it('starting: a game I can play, a Premium one refused, an unknown one', async () => {
    const [g] = await pair();
    const ok = await start(g, { gameId: 'scegli' });
    expect(ok.status).toBe(200);
    expect(ok.headers.get('cache-control')).toBe('no-store');
    expect((await ok.json()).rounds).toHaveLength(10);
    const locked = await start(g, { gameId: 'desideri' });
    expect(locked.status).toBe(403);
    expect(await locked.json()).toEqual({ error: 'PREMIUM_REQUIRED' });
    expect((await start(g, { gameId: 'nope' })).status).toBe(404);
    expect((await start(g, {})).status).toBe(400);
  });

  it('a whole game over HTTP: sealed until both played, the other told at once', async () => {
    const [g, m] = await pair();
    const p = await (await start(g, { gameId: 'parole' })).json();
    expect((await parte(g, p.id, { texts: ['mare'] })).status).toBe(400);
    expect((await parte(g, p.id, { drawing: 'x' })).status).toBe(400);
    expect((await parte(g, p.id, { texts: ['mare', 'casa', 'ridere'] })).status).toBe(200);
    // No phone registered in this test: handled all the same, nothing left waiting.
    const job = await testDb.pushJob.findFirstOrThrow({ where: { userId: m, kind: 'game_turn' } });
    expect(job.status).toBe('SENT');

    const url = `${PARTITE}/${p.id}`;
    const seen = await getPartita(asUser(m, 'GET', url), params(p.id));
    expect(await seen.json()).toMatchObject({ state: 'PLAY', partner: null });
    const open = await (await parte(m, p.id, { texts: ['luce', 'pane', 'forza'] })).json();
    expect(open).toMatchObject({ state: 'OPEN', partner: { texts: ['mare', 'casa', 'ridere'] } });

    const vista = await postVista(asUser(m, 'POST', `${url}/vista`), params(p.id));
    expect(vista.status).toBe(204);
    const hub = await (await getGames(asUser(m, 'GET', '/api/couple/games'))).json();
    expect(hub).toMatchObject({ partite: [], playedToday: ['parole'] });
  });

  it('the second step: only after both parts, only when the game has one', async () => {
    const [g, m] = await pair();
    const p = await (await start(g, { gameId: 'verita' })).json();
    const scelta = (user: string, id: string, choice: unknown) =>
      postScelta(asUser(user, 'POST', `${PARTITE}/${id}/scelta`, { choice }), params(id));
    expect((await scelta(g, p.id, 0)).status).toBe(409);
    await parte(g, p.id, { texts: ['a', 'b', 'c'], lie: 1 });
    await parte(m, p.id, { texts: ['d', 'e', 'f'], lie: 0 });
    expect((await scelta(g, p.id, 3)).status).toBe(400);
    expect((await scelta(g, p.id, 'x')).status).toBe(400);
    expect((await (await scelta(g, p.id, 0)).json()).second.lies).toEqual({ mine: 1, partner: 0 });
    const s = await (await start(g, { gameId: 'scegli' })).json();
    expect((await scelta(g, s.id, 0)).status).toBe(400);
  });

  it('an unknown game is not found', async () => {
    const [g] = await pair();
    const res = await getPartita(asUser(g, 'GET', `${PARTITE}/x`), params('x'));
    expect(res.status).toBe(404);
    expect((await parte(g, 'x', { texts: ['a'] })).status).toBe(404);
  });
});
