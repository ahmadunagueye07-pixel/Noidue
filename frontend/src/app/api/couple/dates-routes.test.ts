import { expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { POST as postCouple } from './route';
import { POST as postJoin } from './join/route';
import { POST as postDate } from './dates/route';
import { DELETE as deleteDate, PATCH as patchDate } from './dates/[id]/route';
import { DELETE as deleteBirthday, PUT as putBirthday } from '../me/birthday/route';

async function pair(names: [string, string] = ['Giulia', 'Marco']) {
  const [g, m] = [await makeUser(names[0]), await makeUser(names[1])];
  const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
  await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
  return { g, m, coupleId: c.id as string };
}

const idParams = (id: string) => ({ params: Promise.resolve({ id }) });

describeDb('le vostre date routes', () => {
  it('add, edit and remove a date; each answer is the couple state', async () => {
    const { g, m } = await pair();
    const added = await postDate(
      asUser(g, 'POST', '/api/couple/dates', { title: 'Il primo bacio', date: '2019-04-20' }),
    );
    expect(added.status).toBe(201);
    const state = await added.json();
    expect(state.dates).toEqual([
      { id: expect.any(String), title: 'Il primo bacio', monthDay: '04-20', year: 2019 },
    ]);
    const id = state.dates[0].id as string;

    const edited = await patchDate(
      asUser(m, 'PATCH', `/api/couple/dates/${id}`, { date: '04-21' }),
      idParams(id),
    );
    expect(edited.status).toBe(200);
    expect((await edited.json()).dates[0]).toMatchObject({ monthDay: '04-21', year: null });

    const removed = await deleteDate(asUser(g, 'DELETE', `/api/couple/dates/${id}`), idParams(id));
    expect(removed.status).toBe(200);
    expect((await removed.json()).dates).toEqual([]);
  });

  it('my birthday, seen by my partner', async () => {
    const { g, m } = await pair();
    const put = await putBirthday(asUser(g, 'PUT', '/api/me/birthday', { birthday: '03-07' }));
    expect(put.status).toBe(200);
    expect((await put.json()).me.birthday).toBe('03-07');
    const seen = await postDate(
      asUser(m, 'POST', '/api/couple/dates', { title: 'Noi', date: '05-01' }),
    );
    expect((await seen.json()).partner.birthday).toBe('03-07');
    const del = await deleteBirthday(asUser(g, 'DELETE', '/api/me/birthday'));
    expect((await del.json()).me.birthday).toBeNull();
  });

  it('refuses the unauthenticated, the forged and the malformed', async () => {
    const { g } = await pair();
    expect(
      (await postDate(asUser(null, 'POST', '/api/couple/dates', { title: 'x', date: '04-20' })))
        .status,
    ).toBe(401);
    expect(
      (await putBirthday(asUser(null, 'PUT', '/api/me/birthday', { birthday: '03-07' }))).status,
    ).toBe(401);
    expect((await deleteBirthday(asUser(null, 'DELETE', '/api/me/birthday'))).status).toBe(401);
    expect(
      (await deleteDate(asUser(null, 'DELETE', '/api/couple/dates/x'), idParams('x'))).status,
    ).toBe(401);
    // A mutation without its CSRF header never runs.
    const forged = new NextRequest('https://test/api/couple/dates', {
      method: 'POST',
      headers: { authorization: `Bearer ${g}`, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Noi', date: '04-20' }),
    });
    expect((await postDate(forged)).status).toBe(403);
    const forgedBirthday = new NextRequest('https://test/api/me/birthday', {
      method: 'PUT',
      headers: { authorization: `Bearer ${g}`, 'content-type': 'application/json' },
      body: JSON.stringify({ birthday: '03-07' }),
    });
    expect((await putBirthday(forgedBirthday)).status).toBe(403);
    expect(await testDb.coupleDate.count()).toBe(0);
    expect(await testDb.user.count({ where: { birthday: { not: null } } })).toBe(0);

    for (const body of [{}, { title: 1, date: '04-20' }, { title: 'Noi', date: 'domani' }]) {
      const res = await postDate(asUser(g, 'POST', '/api/couple/dates', body));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'INVALID_INPUT' });
    }
    for (const body of [{}, { birthday: '2026-03-07' }, { birthday: '31-12' }]) {
      const res = await putBirthday(asUser(g, 'PUT', '/api/me/birthday', body));
      expect(res.status).toBe(400);
    }
  });

  it('a date of another couple answers 404; the twenty-first 409', async () => {
    const { g, coupleId } = await pair();
    const other = await pair(['Sara', 'Luca']);
    const id = (
      await (
        await postDate(asUser(g, 'POST', '/api/couple/dates', { title: 'Noi', date: '04-20' }))
      ).json()
    ).dates[0].id as string;
    const stolen = await patchDate(
      asUser(other.g, 'PATCH', `/api/couple/dates/${id}`, { title: 'Preso' }),
      idParams(id),
    );
    expect(stolen.status).toBe(404);
    expect(await stolen.json()).toEqual({ error: 'NOT_FOUND' });
    expect(
      (await deleteDate(asUser(other.m, 'DELETE', `/api/couple/dates/${id}`), idParams(id))).status,
    ).toBe(404);

    await testDb.coupleDate.createMany({
      data: Array.from({ length: 19 }, (_, i) => ({ coupleId, title: `D${i}`, monthDay: '05-01' })),
    });
    const full = await postDate(
      asUser(g, 'POST', '/api/couple/dates', { title: 'Una', date: '06-01' }),
    );
    expect(full.status).toBe(409);
    expect(await full.json()).toEqual({ error: 'TOO_MANY_DATES' });
  });
});
