import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { GET as getCouple, POST as postCouple } from './route';
import { POST as postInvite } from './invite/route';
import { POST as postJoin } from './join/route';
import { PATCH as patchSettings } from './settings/route';
import { PUT as putProjects } from './projects/route';

describeDb('couple routes', () => {
  it('401 without a session', async () => {
    expect((await getCouple(asUser(null, 'GET', '/api/couple'))).status).toBe(401);
  });

  it('GET 404 NO_COUPLE before creating one', async () => {
    const g = await makeUser('Giulia');
    const res = await getCouple(asUser(g, 'GET', '/api/couple'));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'NO_COUPLE' });
  });

  it('create → invite → join → both see each other', async () => {
    const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
    const created = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
    expect(created.status).toBe('WAITING');
    const reinvited = await (await postInvite(asUser(g, 'POST', '/api/couple/invite'))).json();
    expect(reinvited.inviteCode).not.toBe(created.inviteCode);
    const res = await postJoin(
      asUser(m, 'POST', '/api/couple/join', { code: reinvited.inviteDisplay }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).partner.firstName).toBe('Giulia');
    const seen = await (await getCouple(asUser(g, 'GET', '/api/couple'))).json();
    expect(seen.partner.firstName).toBe('Marco');
  });

  it('the one who was waiting is told at once, not by the next cron', async () => {
    const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
    const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
    await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
    const job = await testDb.pushJob.findFirstOrThrow({
      where: { userId: g, kind: 'partner_joined' },
    });
    // No phone registered in this test: handled all the same, nothing left waiting.
    expect(job.status).toBe('SENT');
  });

  it('join errors carry stable codes', async () => {
    const m = await makeUser('Marco');
    const res = await postJoin(asUser(m, 'POST', '/api/couple/join', { code: 'ZZ999Z' }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'INVITE_NOT_FOUND' });
    const bad = await postJoin(asUser(m, 'POST', '/api/couple/join', {}));
    expect(bad.status).toBe(400);
  });

  it('settings and projects', async () => {
    const g = await makeUser('Giulia');
    await postCouple(asUser(g, 'POST', '/api/couple'));
    const s = await patchSettings(
      asUser(g, 'PATCH', '/api/couple/settings', { ritualTime: '25:00' }),
    );
    expect(s.status).toBe(400);
    const ok = await (
      await patchSettings(asUser(g, 'PATCH', '/api/couple/settings', { ritualTime: '21:00' }))
    ).json();
    expect(ok.ritualTime).toBe('21:00');
    const p = await putProjects(
      asUser(g, 'PUT', '/api/couple/projects', {
        projects: [{ type: 'VIAGGIO', title: 'Viaggio', targetLabel: 'maggio 2027' }],
      }),
    );
    expect((await p.json()).projects[0].targetLabel).toBe('maggio 2027');
  });
});
