import { expect, it } from 'vitest';
import { describeDb, makeUser } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { POST as postCouple } from './route';
import { POST as postJoin } from './join/route';
import { POST as postMood } from './mood/route';
import { POST as postTiPenso } from './ti-penso/route';

async function pair(): Promise<[string, string]> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
  await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
  return [g, m];
}

describeDb('mood & ti penso routes', () => {
  it('sets a mood and returns the block', async () => {
    const [g] = await pair();
    const res = await postMood(
      asUser(g, 'POST', '/api/couple/mood', { value: 'FELICE', clientId: crypto.randomUUID() }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).mine).toBe('FELICE');
  });

  it('400 for an unknown mood', async () => {
    const [g] = await pair();
    const res = await postMood(
      asUser(g, 'POST', '/api/couple/mood', { value: 'NOTTE', clientId: crypto.randomUUID() }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'INVALID_INPUT' });
  });

  it('Ti penso: 204, then 429 TOO_FAST', async () => {
    const [g] = await pair();
    expect((await postTiPenso(asUser(g, 'POST', '/api/couple/ti-penso'))).status).toBe(204);
    const again = await postTiPenso(asUser(g, 'POST', '/api/couple/ti-penso'));
    expect(again.status).toBe(429);
    expect(await again.json()).toEqual({ error: 'TOO_FAST' });
  });
});
