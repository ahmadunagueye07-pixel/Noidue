import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { createCouple } from './couple';
import { coupleRoute } from './couple-route';
import { markDay } from './day-record';

const { me } = vi.hoisted(() => ({ me: { id: '' } }));
vi.mock('./route-auth', () => ({ authUserId: async () => me.id }));

const NOW = new Date('2026-12-15T09:00:00Z');

/** What the app receives when the work behind a route fails that way. */
async function answerOf(work: () => Promise<unknown>): Promise<{ status: number; error: unknown }> {
  const route = coupleRoute(async () => {
    await work();
    return NextResponse.json({});
  });
  const res = await route(new NextRequest('http://localhost/api/couple/x', { method: 'POST' }));
  return { status: res.status, error: ((await res.json()) as { error?: unknown }).error };
}

describeDb('coupleRoute: what goes away while it is being written on', () => {
  let coupleId: string;
  beforeEach(async () => {
    me.id = await makeUser('Giulia');
    coupleId = (await createCouple(me.id, NOW)).id;
  });
  const erase = () => testDb.couple.delete({ where: { id: coupleId } });

  it.each([
    [
      'a line added to it',
      () => testDb.coupleDate.create({ data: { coupleId, title: 'x', monthDay: '05-04' } }),
    ],
    [
      'a change to it',
      () => testDb.couple.update({ where: { id: coupleId }, data: { city: 'x' } }),
    ],
    ['a raw query', () => markDay(testDb, coupleId, '2026-12-15', me.id, true)],
  ])('the space, with %s: « no space », not a technical error', async (_, write) => {
    expect(
      await answerOf(async () => {
        await erase(); // my partner erases their account, right now
        await write();
      }),
    ).toEqual({ status: 404, error: 'NO_COUPLE' });
  });

  it('a project my partner has just deleted: gone, the space is still there', async () => {
    expect(
      await answerOf(() =>
        testDb.lifeProject.update({ where: { id: 'gone' }, data: { title: 'x' } }),
      ),
    ).toEqual({ status: 404, error: 'NOT_FOUND' });
  });

  it('any other failure is still a failure', async () => {
    await expect(answerOf(() => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    await expect(
      answerOf(() => testDb.$queryRaw`SELECT * FROM "NoSuchTable"`),
    ).rejects.toMatchObject({ code: 'P2010' });
  });
});
