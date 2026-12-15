import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { POST as postCouple } from './route';
import { POST as postJoin } from './join/route';
import { GET as getToday } from './today/route';
import { GET as getAnswers, POST as postAnswer } from './answers/route';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-12T19:47:00Z')); // 20:47 in Rome
});
afterEach(() => vi.useRealTimers());

async function pair(): Promise<[string, string]> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
  await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
  return [g, m];
}

describeDb('ritual routes', () => {
  it('409 COUPLE_INCOMPLETE while the partner has not joined', async () => {
    const g = await makeUser('Giulia');
    await postCouple(asUser(g, 'POST', '/api/couple'));
    const res = await getToday(asUser(g, 'GET', '/api/couple/today'));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'COUPLE_INCOMPLETE' });
  });

  it('GOLDEN RULE over HTTP', async () => {
    const [g, m] = await pair();
    const t = await (await getToday(asUser(g, 'GET', '/api/couple/today'))).json();
    const sent = await postAnswer(
      asUser(m, 'POST', '/api/couple/answers', {
        day: t.day,
        text: 'SEGRETO-MARCO',
        clientId: crypto.randomUUID(),
      }),
    );
    expect(sent.status).toBe(201);
    const raw = await (await getToday(asUser(g, 'GET', '/api/couple/today'))).text();
    expect(raw).not.toContain('SEGRETO-MARCO');
    expect(JSON.parse(raw).partner.hasAnswered).toBe(true);

    const mine = await postAnswer(
      asUser(g, 'POST', '/api/couple/answers', {
        day: t.day,
        text: 'la mia',
        clientId: crypto.randomUUID(),
      }),
    );
    expect((await mine.json()).partner.text).toBe('SEGRETO-MARCO');
  });

  it('replay returns 200, second answer 409 ALREADY_SEALED, bad body 400', async () => {
    const [g] = await pair();
    const t = await (await getToday(asUser(g, 'GET', '/api/couple/today'))).json();
    const clientId = crypto.randomUUID();
    const body = { day: t.day, text: 'una', clientId };
    expect((await postAnswer(asUser(g, 'POST', '/api/couple/answers', body))).status).toBe(201);
    expect((await postAnswer(asUser(g, 'POST', '/api/couple/answers', body))).status).toBe(200);
    const again = await postAnswer(
      asUser(g, 'POST', '/api/couple/answers', { ...body, clientId: crypto.randomUUID() }),
    );
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: 'ALREADY_SEALED' });
    const bad = await postAnswer(
      asUser(g, 'POST', '/api/couple/answers', { day: t.day, text: 'x', clientId: 'not-a-uuid' }),
    );
    expect(bad.status).toBe(400);
  });

  it('GET answers returns the archive', async () => {
    const [g] = await pair();
    const res = await getAnswers(asUser(g, 'GET', '/api/couple/answers?tema=Ricordi'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ items: [], nextCursor: null });
  });
});
