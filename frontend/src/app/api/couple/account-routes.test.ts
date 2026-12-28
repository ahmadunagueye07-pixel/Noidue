import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { GET as getCouple, POST as postCouple } from './route';
import { POST as postJoin } from './join/route';
import { POST as postLeave } from './leave/route';
import { DELETE as deleteMe } from '../me/route';
import { GET as getExport } from '../me/export/route';
import { DELETE as unshareCycle, PUT as shareCycle } from '../me/cycle/route';

async function pair(): Promise<[string, string]> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
  await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
  return [g, m];
}

describeDb('account routes', () => {
  it('leave: 204, then Giulia sees the space closed and Marco has none', async () => {
    const [g, m] = await pair();
    expect((await postLeave(asUser(m, 'POST', '/api/couple/leave'))).status).toBe(204);
    const seen = await (await getCouple(asUser(g, 'GET', '/api/couple'))).json();
    expect(seen.closed.formerMemberName).toBe('Marco');
    expect((await getCouple(asUser(m, 'GET', '/api/couple'))).status).toBe(404);
  });

  it('delete needs { confirm: true }, then the account is gone', async () => {
    const [g] = await pair();
    const refused = await deleteMe(asUser(g, 'DELETE', '/api/me', {}));
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({ error: 'CONFIRM_REQUIRED' });
    expect((await deleteMe(asUser(g, 'DELETE', '/api/me', { confirm: true }))).status).toBe(204);
    expect(await testDb.user.findUnique({ where: { id: g } })).toBeNull();
  });

  it('export: a JSON file to share', async () => {
    const [g] = await pair();
    const res = await getExport(asUser(g, 'GET', '/api/me/export'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="noidue-/);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toMatchObject({ version: 1, couple: { partner: 'Marco' } });
  });

  it('cycle: sharing needs explicit consent; the partner then sees the next start', async () => {
    const [g, m] = await pair();
    const today = new Date().toISOString().slice(0, 10);
    const noConsent = await shareCycle(
      asUser(g, 'PUT', '/api/me/cycle', { lastStart: today, length: 28 }),
    );
    expect(noConsent.status).toBe(400);
    const ok = await shareCycle(
      asUser(g, 'PUT', '/api/me/cycle', { lastStart: today, length: 28, consent: true }),
    );
    expect(ok.status).toBe(204);
    const seen = await (await getCouple(asUser(m, 'GET', '/api/couple'))).json();
    expect(seen.partnerCycle).toEqual({ nextStart: expect.any(String) });
    expect((await unshareCycle(asUser(g, 'DELETE', '/api/me/cycle'))).status).toBe(204);
    const after = await (await getCouple(asUser(m, 'GET', '/api/couple'))).json();
    expect(after.partnerCycle).toBeNull();
  });
});
