// La réponse se perd en route, le téléphone renvoie la même chose : un seul ajout.
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { generateKey } from '@/lib/server/crypto';
import { leaveCouple } from '@/lib/server/noidue/account';
import { DATE_LIMITS } from '@/lib/server/noidue/couple-dates';
import { purgeOldMarks } from '@/lib/server/noidue/once';
import { POST as postNote } from '../me/garden/route';
import { POST as postDate } from './dates/route';
import { POST as postJoin } from './join/route';
import { PATCH as patchProject } from './projects/[id]/route';
import { POST as postStep } from './projects/[id]/steps/route';
import { POST as postProject } from './projects/route';
import { POST as postCouple } from './route';

const KEY = generateKey();
beforeEach(() => vi.stubEnv('NOIDUE_DATA_KEY', KEY));
afterEach(() => vi.unstubAllEnvs());

async function pair(a = 'Giulia', b = 'Marco'): Promise<[string, string]> {
  const [g, m] = [await makeUser(a), await makeUser(b)];
  const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
  await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
  return [g, m];
}

type Json = Record<string, unknown> & { id: string };
const read = async (r: Response) => ({ status: r.status, body: (await r.json()) as Json });
const params = <P>(p: P) => ({ params: Promise.resolve(p) });
const at = '/api/couple/projects';

const date = async (u: string, body: object) =>
  read(await postDate(asUser(u, 'POST', '/api/couple/dates', body)));
const project = async (u: string, body: object) =>
  read(await postProject(asUser(u, 'POST', at, { type: 'ALTRO', title: 'Orto', ...body })));
const step = async (u: string, id: string, body: object) =>
  read(await postStep(asUser(u, 'POST', `${at}/${id}/steps`, body), params({ id })));
const money = async (u: string, id: string, body: object) =>
  read(await patchProject(asUser(u, 'PATCH', `${at}/${id}`, body), params({ id })));
const note = async (u: string, body: object) =>
  read(await postNote(asUser(u, 'POST', '/api/me/garden', body)));

describeDb('the same addition, sent again because its answer was lost', () => {
  it('a date: once, and the couple is answered as the first time', async () => {
    const [g] = await pair();
    const body = { title: 'Il primo viaggio', date: '2021-05-04', clientId: randomUUID() };
    const first = await date(g, body);
    expect(first.status).toBe(201);
    expect(await date(g, body)).toEqual(first);
    expect(await testDb.coupleDate.count()).toBe(1);
  });

  it('a project: once, and it is the same one', async () => {
    const [g] = await pair();
    const body = { type: 'CASA', title: 'Casa', firstStep: 'La banca', clientId: randomUUID() };
    const first = await project(g, body);
    expect(first.status).toBe(201);
    expect(await project(g, body)).toEqual(first);
    expect(await testDb.lifeProject.count()).toBe(1);
  });

  it('a step: once', async () => {
    const [g] = await pair();
    const { body: p } = await project(g, {});
    const body = { title: 'Comprare i semi', clientId: randomUUID() };
    const first = await step(g, p.id, body);
    expect(first.status).toBe(201);
    expect(await step(g, p.id, body)).toEqual(first);
    expect(await testDb.projectStep.count()).toBe(1);
  });

  it('money for the fund: counted once, with the goal set by the same touch', async () => {
    const [g, m] = await pair();
    const { body: p } = await project(g, {});
    const body = { addCents: 5_000, goalCents: 80_000, clientId: randomUUID() };
    expect((await money(g, p.id, body)).body).toMatchObject({ savedCents: 5_000 });
    // Meanwhile my partner puts the same amount aside: that one does count.
    await money(m, p.id, { addCents: 5_000, clientId: randomUUID() });
    expect((await money(g, p.id, body)).body).toMatchObject({
      savedCents: 10_000,
      goalCents: 80_000,
    });
  });

  it('a note of my garden: once', async () => {
    const [g] = await pair();
    const body = { text: 'Un libro sui giardini', clientId: randomUUID() };
    const first = await note(g, body);
    expect(first.status).toBe(201);
    expect(await note(g, body)).toEqual(first);
    expect(await testDb.gardenNote.count()).toBe(1);
  });

  it('sent again while the first is still being saved: waits for it, adds nothing', async () => {
    const [g] = await pair();
    const clientId = randomUUID();
    const { coupleId } = await testDb.coupleMember.findUniqueOrThrow({ where: { userId: g } });
    const other = new PrismaClient({
      datasources: { db: { url: process.env.NOIDUE_TEST_DATABASE_URL! } },
    });
    let release!: () => void;
    const hold = new Promise<void>((r) => (release = r));
    let written!: () => void;
    const isWritten = new Promise<void>((r) => (written = r));
    const first = other.$transaction(
      async (tx) => {
        await tx.clientWrite.create({ data: { userId: g, clientId, refId: coupleId } });
        await tx.coupleDate.create({ data: { coupleId, title: 'Il cane', monthDay: '03-02' } });
        written();
        await hold;
      },
      { timeout: 15_000 },
    );
    try {
      await isWritten;
      const again = date(g, { title: 'Il cane', date: '03-02', clientId });
      await new Promise((r) => setTimeout(r, 300));
      release();
      await first;
      expect((await again).status).toBe(201);
      expect(await testDb.coupleDate.count()).toBe(1);
    } finally {
      release();
      await other.$disconnect();
    }
  });

  it('another mark, or none (an older app): a second one, as before', async () => {
    const [g, m] = await pair();
    const clientId = randomUUID();
    const body = { title: 'Il cane', date: '03-02' };
    await date(g, { ...body, clientId });
    await date(g, { ...body, clientId: randomUUID() });
    await date(g, body);
    await date(g, body);
    // The mark is each person's own: the same one from my partner is another thing.
    await date(m, { ...body, clientId });
    expect(await testDb.coupleDate.count()).toBe(5);
    expect((await date(g, { ...body, clientId: 'x' })).status).toBe(400);
  });

  it('refused the first time: nothing is kept, the same thing goes through later', async () => {
    const [g] = await pair();
    const { coupleId } = await testDb.coupleMember.findUniqueOrThrow({ where: { userId: g } });
    await testDb.coupleDate.createMany({
      data: Array.from({ length: DATE_LIMITS.dates }, (_, i) => ({
        coupleId,
        title: `n. ${i}`,
        monthDay: '05-04',
      })),
    });
    const body = { title: 'Il cane', date: '03-02', clientId: randomUUID() };
    expect((await date(g, body)).body).toEqual({ error: 'TOO_MANY_DATES' });
    await testDb.coupleDate.deleteMany({ where: { title: 'n. 0' } });
    expect((await date(g, body)).status).toBe(201);
    expect(await testDb.coupleDate.count({ where: { title: 'Il cane' } })).toBe(1);
  });

  it('a mark opens nothing of another couple', async () => {
    const [g] = await pair();
    const [s] = await pair('Sara', 'Luca');
    const { body: mine } = await project(g, { title: 'Orto' });
    const { body: theirs } = await project(s, { title: 'Segreto' });
    const clientId = randomUUID();
    await step(g, mine.id, { title: 'x', clientId });
    await money(g, mine.id, { addCents: 100, clientId: randomUUID() });
    for (const r of [
      await step(g, theirs.id, { title: 'x', clientId }),
      await money(g, theirs.id, { addCents: 100, clientId }),
    ])
      expect(r).toEqual({ status: 404, body: { error: 'NOT_FOUND' } });
  });

  it('nor of the space I have left since', async () => {
    const [g] = await pair();
    const body = { title: 'Orto', clientId: randomUUID() };
    expect((await project(g, body)).status).toBe(201);
    await leaveCouple(g);
    await postCouple(asUser(g, 'POST', '/api/couple'));
    expect(await project(g, body)).toEqual({ status: 404, body: { error: 'NOT_FOUND' } });
  });

  it('what was added is gone meanwhile: said, not added again', async () => {
    const [g] = await pair();
    const body = { clientId: randomUUID() };
    await project(g, body);
    await testDb.lifeProject.deleteMany();
    expect(await project(g, body)).toEqual({ status: 404, body: { error: 'NOT_FOUND' } });
    const n = { text: 'x', clientId: randomUUID() };
    await note(g, n);
    await testDb.gardenNote.deleteMany();
    expect(await note(g, n)).toEqual({ status: 404, body: { error: 'NOT_FOUND' } });
  });

  it('marks are forgotten after two days', async () => {
    const [g] = await pair();
    await date(g, { title: 'Il cane', date: '03-02', clientId: randomUUID() });
    const { createdAt } = await testDb.clientWrite.findFirstOrThrow();
    const after = (h: number) => new Date(createdAt.getTime() + h * 3_600_000);
    expect(await purgeOldMarks(after(47))).toBe(0);
    expect(await purgeOldMarks(after(49))).toBe(1);
  });
});
