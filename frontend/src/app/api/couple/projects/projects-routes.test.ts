import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { POST as postCouple } from '../route';
import { POST as postJoin } from '../join/route';
import { POST as postProject } from './route';
import { DELETE as deleteProject, PATCH as patchProject } from './[id]/route';
import { POST as postStep } from './[id]/steps/route';
import { DELETE as deleteStep, PATCH as patchStep } from './[id]/steps/[stepId]/route';

async function pair(a = 'Giulia', b = 'Marco'): Promise<[string, string]> {
  const [g, m] = [await makeUser(a), await makeUser(b)];
  const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
  await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
  return [g, m];
}

const params = <P>(p: P) => ({ params: Promise.resolve(p) });

describeDb('project routes', () => {
  it('add a project, fund it, complete a step: the partner is told', async () => {
    const [g, m] = await pair();
    const created = await postProject(
      asUser(g, 'POST', '/api/couple/projects', {
        type: 'MATRIMONIO',
        title: 'Matrimonio',
        targetDate: '2027-06-19',
      }),
    );
    expect(created.status).toBe(201);
    const p = await created.json();
    expect(p.steps).toHaveLength(9);
    expect(p.targetDate).toBe('2027-06-19');

    const funded = await patchProject(
      asUser(m, 'PATCH', `/api/couple/projects/${p.id}`, { goalCents: 800_000, addCents: 240_000 }),
      params({ id: p.id }),
    );
    expect(await funded.json()).toMatchObject({ goalCents: 800_000, savedCents: 240_000 });

    const step = p.steps[0];
    const done = await patchStep(
      asUser(g, 'PATCH', `/api/couple/projects/${p.id}/steps/${step.id}`, { done: true }),
      params({ id: p.id, stepId: step.id }),
    );
    expect(done.status).toBe(200);
    expect((await done.json()).steps[0].done).toBe(true);
    const jobs = await testDb.pushJob.findMany({ where: { kind: 'project_step' } });
    expect(jobs.map((j) => j.userId)).toEqual([m]);
  });

  it('steps: add with an owner, then delete', async () => {
    const [g, m] = await pair();
    const p = await (
      await postProject(asUser(g, 'POST', '/api/couple/projects', { type: 'ALTRO', title: 'Orto' }))
    ).json();
    expect(p.steps).toEqual([]);
    const added = await postStep(
      asUser(g, 'POST', `/api/couple/projects/${p.id}/steps`, {
        title: 'Comprare i semi',
        ownerId: m,
        dueLabel: 'marzo',
      }),
      params({ id: p.id }),
    );
    expect(added.status).toBe(201);
    const s = (await added.json()).steps[0];
    expect(s).toMatchObject({ title: 'Comprare i semi', ownerId: m, dueLabel: 'marzo' });
    const left = await deleteStep(
      asUser(m, 'DELETE', `/api/couple/projects/${p.id}/steps/${s.id}`),
      params({ id: p.id, stepId: s.id }),
    );
    expect((await left.json()).steps).toEqual([]);
  });

  it("another couple's project is 404, a bad body is 400, delete is 204", async () => {
    const [g] = await pair();
    const [x] = await pair('Sara', 'Luca');
    const p = await (
      await postProject(asUser(g, 'POST', '/api/couple/projects', { type: 'CASA', title: 'Casa' }))
    ).json();
    const foreign = await patchProject(
      asUser(x, 'PATCH', `/api/couple/projects/${p.id}`, { title: 'Mia' }),
      params({ id: p.id }),
    );
    expect(foreign.status).toBe(404);
    expect(await foreign.json()).toEqual({ error: 'NOT_FOUND' });
    const bad = await patchProject(
      asUser(g, 'PATCH', `/api/couple/projects/${p.id}`, { addCents: 'mille' }),
      params({ id: p.id }),
    );
    expect(bad.status).toBe(400);
    const gone = await deleteProject(
      asUser(g, 'DELETE', `/api/couple/projects/${p.id}`),
      params({ id: p.id }),
    );
    expect(gone.status).toBe(204);
    const again = await deleteProject(
      asUser(g, 'DELETE', `/api/couple/projects/${p.id}`),
      params({ id: p.id }),
    );
    expect(again.status).toBe(404);
  });
});
