import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { POST as postCouple } from './route';
import { POST as postJoin } from './join/route';
import { GET as getToday } from './today/route';
import { readPng } from '@/test-utils/png';
import { GET as getHeart } from './hearts/[week]/route';
import { GET as getImage } from './hearts/image/route';
import { POST as postSentence } from './sentence/route';

const WEEK = '2026-12-28';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-30T20:34:00Z')); // Wednesday, 21:34 in Rome
});
afterEach(() => vi.useRealTimers());

async function pair(): Promise<[string, string]> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
  await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
  return [g, m];
}
const send = (userId: string | null, body: object) =>
  postSentence(
    asUser(userId, 'POST', '/api/couple/sentence', {
      week: WEEK,
      clientId: crypto.randomUUID(),
      ...body,
    }),
  );
const today = (userId: string) => getToday(asUser(userId, 'GET', '/api/couple/today'));

describeDb('la frase a metà over HTTP', () => {
  it('each half answers with the evening as it now is, the second one with the whole', async () => {
    const [g, m] = await pair();
    expect((await (await today(g)).json()).sentence).toMatchObject({ first: true, mine: null });
    const first = await send(g, { text: "metto su l'acqua per la pasta" });
    expect(first.status).toBe(201);
    expect((await first.json()).sentence).toMatchObject({
      mine: "metto su l'acqua per la pasta",
      whole: null,
    });
    const second = await send(m, { text: 'hai sempre qualcosa da raccontarmi' });
    expect(second.status).toBe(201);
    const whole = {
      text: "Quando torni a casa, io metto su l'acqua per la pasta, perché tu hai sempre qualcosa da raccontarmi.",
      day: '2026-12-30',
    };
    expect((await second.json()).sentence.whole).toEqual(whole);
    expect((await (await today(g)).json()).sentence.whole).toEqual(whole);
  });

  it('GOLDEN RULE: that a half is there is said, what it says is not', async () => {
    const [g, m] = await pair();
    await send(m, { text: 'SEGRETO-MARCO' });
    const week = asUser(g, 'GET', `/api/couple/hearts/${WEEK}`);
    const seen = [
      await (await today(g)).text(),
      await (await getHeart(week, { params: Promise.resolve({ week: WEEK }) })).text(),
    ];
    for (const raw of seen) {
      expect(raw).not.toContain('SEGRETO-MARCO');
      expect(JSON.parse(raw).sentence).toMatchObject({ partnerSealed: true, whole: null });
    }
  });

  it('sent again: 200, and nothing twice', async () => {
    const [g] = await pair();
    const body = { text: 'canto', clientId: crypto.randomUUID() };
    expect((await send(g, body)).status).toBe(201);
    const again = await send(g, body);
    expect(again.status).toBe(200);
    expect((await again.json()).sentence.mine).toBe('canto');
    expect(await testDb.sentenceHalf.count()).toBe(1);
  });

  it('says why it is refused', async () => {
    const [g] = await pair();
    const refused = async (body: object) => {
      const res = await send(g, body);
      return [res.status, (await res.json()).error];
    };
    const text = 'canto';
    for (const bad of [
      { text: '' },
      { text: 'a'.repeat(47) },
      { text: 'due\nrighe' },
      { text: 7 },
      { text, clientId: 'x' },
      { text, week: 'ieri' },
    ])
      expect(await refused(bad), JSON.stringify(bad)).toEqual([400, 'INVALID_INPUT']);
    expect(await refused({ text, week: '2026-12-21' })).toEqual([400, 'INVALID_DAY']);
    await send(g, { text });
    expect(await refused({ text })).toEqual([409, 'ALREADY_SEALED']);
    vi.setSystemTime(new Date('2027-01-06T19:00:00Z')); // Wednesday, before the question
    expect(await refused({ text, week: '2027-01-04' })).toEqual([409, 'NOT_YET']);
  });

  it('gives its image to the two of them, once it is whole', async () => {
    const [g, m] = await pair();
    const image = (id: string | null) =>
      getImage(asUser(id, 'GET', `/api/couple/hearts/image?week=${WEEK}&frase=1`));
    await send(g, { text: 'canto' });
    for (const id of [g, m]) expect((await image(id)).status).toBe(404);
    await send(m, { text: 'ridi' });
    expect((await image(null)).status).toBe(401);
    for (const id of [g, m]) {
      const res = await image(id);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('image/png');
      expect(res.headers.get('cache-control')).toBe('no-store');
      const p = readPng(new Uint8Array(await res.arrayBuffer()));
      expect([p.width, p.height, p.at(4, 4)]).toEqual([1080, 1350, '#6e2434']);
    }
  });

  it('is for the two of them only', async () => {
    expect((await send(null, { text: 'canto' })).status).toBe(401);
    const alone = await makeUser('Anna');
    expect((await send(alone, { text: 'canto' })).status).toBe(404);
    await postCouple(asUser(alone, 'POST', '/api/couple'));
    const res = await send(alone, { text: 'canto' });
    expect([res.status, await res.json()]).toEqual([409, { error: 'COUPLE_INCOMPLETE' }]);
  });
});
