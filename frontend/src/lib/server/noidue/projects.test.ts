import { describe, expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { createCouple, getCoupleState, joinCouple } from './couple';
import {
  addProject,
  addStep,
  deleteProject,
  deleteStep,
  saveOnboardingProjects,
  updateProject,
  updateStep,
} from './projects';
import { STEP_TEMPLATES } from './project-templates';

const NOW = new Date('2026-12-12T19:47:00Z');

async function pair() {
  const g = await makeUser('Giulia');
  const m = await makeUser('Marco');
  const c = await createCouple(g, NOW);
  await joinCouple(m, c.inviteCode, NOW);
  return { g, m };
}

describe('step templates', () => {
  it('match the mockups: Matrimonio 9, Viaggio 5, Casa 6, Bebè 5, the others empty', () => {
    expect(STEP_TEMPLATES.MATRIMONIO).toHaveLength(9);
    expect(STEP_TEMPLATES.MATRIMONIO[0]).toBe('Luogo');
    expect(STEP_TEMPLATES.MATRIMONIO[8]).toBe('Anelli e viaggio di nozze');
    expect(STEP_TEMPLATES.VIAGGIO).toHaveLength(5);
    expect(STEP_TEMPLATES.CASA).toHaveLength(6);
    expect(STEP_TEMPLATES.BEBE).toEqual([
      'Parlarne con calma',
      'Visita dal medico',
      'La stanza',
      'Congedi',
      'Il nome',
    ]);
    expect(STEP_TEMPLATES.STUDI).toEqual([]);
    expect(STEP_TEMPLATES.NUOVA_VITA).toEqual([]);
    expect(STEP_TEMPLATES.ALTRO).toEqual([]);
  });
});

describeDb('life projects', () => {
  it('onboarding creates template steps, with the chosen first step first', async () => {
    const { g } = await pair();
    const s = await saveOnboardingProjects(g, [
      { type: 'MATRIMONIO', title: 'Matrimonio', targetLabel: 'Giugno 2027, a Siena' },
      { type: 'BEBE', title: 'Bebè', firstStep: 'Parlarne a cena' },
      { type: 'STUDI', title: 'Studio' },
    ]);
    const byType = Object.fromEntries(s.projects.map((p) => [p.type, p]));
    expect(byType.MATRIMONIO!.steps.map((x) => x.title)).toEqual([...STEP_TEMPLATES.MATRIMONIO]);
    expect(byType.BEBE!.steps).toHaveLength(6);
    expect(byType.BEBE!.steps[0]).toMatchObject({ title: 'Parlarne a cena', ownerId: null });
    expect(byType.STUDI!.steps).toEqual([]);
    expect(byType.MATRIMONIO!).toMatchObject({ savedCents: 0, goalCents: null, discuss: false });
  });

  it('saving onboarding again keeps steps, done flags and the fund (Review Focus 4)', async () => {
    const { g } = await pair();
    const first = await saveOnboardingProjects(g, [
      { type: 'CASA', title: 'Casa nostra' },
      { type: 'VIAGGIO', title: 'Viaggio' },
    ]);
    const casa = first.projects.find((p) => p.type === 'CASA')!;
    await updateStep(g, casa.id, casa.steps[0]!.id, { done: true }, NOW);
    await updateProject(g, casa.id, { goalCents: 900_000, savedCents: 315_000 });
    const viaggio = first.projects.find((p) => p.type === 'VIAGGIO')!;
    const again = await saveOnboardingProjects(
      g,
      [{ type: 'CASA', title: 'Casa a Firenze', targetLabel: 'fine 2027' }],
      [viaggio.id],
    );
    expect(again.projects).toHaveLength(1);
    const kept = again.projects[0]!;
    expect(kept.id).toBe(casa.id);
    expect(kept.title).toBe('Casa a Firenze');
    expect(kept.steps).toHaveLength(6);
    expect(kept.steps[0]!.done).toBe(true);
    expect(kept).toMatchObject({ goalCents: 900_000, savedCents: 315_000 });
  });

  it('saving again without a date clears the one written before', async () => {
    const { g } = await pair();
    await saveOnboardingProjects(g, [{ type: 'CASA', title: 'Casa', targetLabel: 'fine 2027' }]);
    const again = await saveOnboardingProjects(g, [{ type: 'CASA', title: 'Casa' }]);
    expect(again.projects[0]).toMatchObject({ targetLabel: null });
  });

  it('a save deletes only the projects it names: the partner’s survive', async () => {
    const { g, m } = await pair();
    // Both partners on the projects step at once: Marco never saw Giulia's list.
    const giulia = await saveOnboardingProjects(g, [{ type: 'MATRIMONIO', title: 'Matrimonio' }]);
    const marco = await saveOnboardingProjects(m, [{ type: 'CASA', title: 'Casa' }]);
    expect(marco.projects.map((p) => p.type).sort()).toEqual(['CASA', 'MATRIMONIO']);

    // Ids of another couple, or of a type chosen in the same save, are left alone.
    const x = await makeUser('Luca');
    const y = await makeUser('Sara');
    const other = await createCouple(x, NOW);
    await joinCouple(y, other.inviteCode, NOW);
    const theirs = await addProject(x, { type: 'VIAGGIO', title: 'Viaggio' });
    const matrimonio = giulia.projects[0]!;
    const s = await saveOnboardingProjects(
      g,
      [
        { type: 'MATRIMONIO', title: 'Matrimonio' },
        { type: 'CASA', title: 'Casa' },
      ],
      [theirs.id, matrimonio.id, 'not-an-id'],
    );
    expect(s.projects.map((p) => p.type).sort()).toEqual(['CASA', 'MATRIMONIO']);
    expect(await testDb.lifeProject.findUnique({ where: { id: theirs.id } })).not.toBeNull();
  });

  it('tells the form which projects it created: never one it only updated', async () => {
    const { g, m } = await pair();
    const giulia = await saveOnboardingProjects(g, [{ type: 'VIAGGIO', title: 'Viaggio' }]);
    const viaggio = giulia.projects[0]!;
    expect(giulia.created).toEqual([viaggio.id]);
    // Marco picks the same type a moment later: Giulia's project is updated, not his.
    const marco = await saveOnboardingProjects(m, [
      { type: 'VIAGGIO', title: 'Viaggio' },
      { type: 'CASA', title: 'Casa' },
    ]);
    const casa = marco.projects.find((p) => p.type === 'CASA')!;
    expect(marco.created).toEqual([casa.id]);
    expect(marco.projects.find((p) => p.type === 'VIAGGIO')!.id).toBe(viaggio.id);
  });

  it('the onboarding save respects the 12-project limit, all or nothing', async () => {
    const { g } = await pair();
    for (let i = 0; i < 10; i++) await addProject(g, { type: 'VIAGGIO', title: `Viaggio ${i}` });
    await expect(
      saveOnboardingProjects(g, [
        { type: 'MATRIMONIO', title: 'Matrimonio' },
        { type: 'CASA', title: 'Casa' },
        { type: 'BEBE', title: 'Bebè' },
      ]),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(await testDb.lifeProject.count()).toBe(10);
  });

  it('a new first step renames the step it created, never a done or edited one', async () => {
    const { g } = await pair();
    let s = await saveOnboardingProjects(g, [
      { type: 'BEBE', title: 'Bebè', firstStep: 'Parlarne a cena' },
      { type: 'STUDI', title: 'Studio' },
    ]);
    const bebe = () => s.projects.find((p) => p.type === 'BEBE')!;
    const studi = () => s.projects.find((p) => p.type === 'STUDI')!;
    expect(bebe().steps[0]!.title).toBe('Parlarne a cena');

    s = await saveOnboardingProjects(g, [
      { type: 'BEBE', title: 'Bebè', firstStep: 'Parlarne domenica' },
      { type: 'STUDI', title: 'Studio', firstStep: 'Scegliere il corso' },
    ]);
    expect(bebe().steps.map((x) => x.title)).toEqual(['Parlarne domenica', ...STEP_TEMPLATES.BEBE]);
    // A project born without a first step gets it on top, once.
    expect(studi().steps.map((x) => x.title)).toEqual(['Scegliere il corso']);
    s = await saveOnboardingProjects(g, [
      { type: 'BEBE', title: 'Bebè', firstStep: 'Parlarne domenica' },
      { type: 'STUDI', title: 'Studio', firstStep: 'Scegliere il corso' },
    ]);
    expect(studi().steps).toHaveLength(1);

    // Once done, the step is history: a later edit of the form leaves it alone.
    await updateStep(g, bebe().id, bebe().steps[0]!.id, { done: true }, NOW);
    s = await saveOnboardingProjects(g, [
      { type: 'BEBE', title: 'Bebè', firstStep: 'Parlarne in vacanza' },
      { type: 'STUDI', title: 'Studio' },
    ]);
    expect(bebe().steps[0]).toMatchObject({ title: 'Parlarne domenica', done: true });
    expect(bebe().steps).toHaveLength(6);
    // Clearing the first step never deletes a step.
    expect(studi().steps.map((x) => x.title)).toEqual(['Scegliere il corso']);
  });

  it('adding to the fund is atomic', async () => {
    const { g, m } = await pair();
    const p = await addProject(g, { type: 'VIAGGIO', title: 'Viaggio — Lisbona' });
    await updateProject(g, p.id, { goalCents: 120_000 });
    await Promise.all([
      updateProject(g, p.id, { addCents: 500 }),
      updateProject(m, p.id, { addCents: 500 }),
    ]);
    const s = await getCoupleState(g, NOW);
    expect(s!.projects[0]!.savedCents).toBe(1000);
  });

  it('refuses a fund above the limit or below zero', async () => {
    const { g } = await pair();
    const p = await addProject(g, { type: 'CASA', title: 'Casa' });
    await expect(updateProject(g, p.id, { savedCents: -1 })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await updateProject(g, p.id, { savedCents: 99_999_900 });
    await expect(updateProject(g, p.id, { addCents: 200 })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });

  it('a done step notifies the partner once, even after undo and redo', async () => {
    const { g, m } = await pair();
    const p = await addProject(g, { type: 'MATRIMONIO', title: 'Matrimonio — Siena' });
    const step = p.steps[2]!;
    const done = await updateStep(g, p.id, step.id, { done: true }, NOW);
    expect(done.steps[2]).toMatchObject({ done: true });
    await updateStep(g, p.id, step.id, { done: false }, NOW);
    await updateStep(g, p.id, step.id, { done: true }, NOW);
    const jobs = await testDb.pushJob.findMany({ where: { kind: 'project_step' } });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.userId).toBe(m);
    expect(jobs[0]!.title).toBe('Giulia ha completato una tappa');
    expect(jobs[0]!.body).toBe('Un passo in più verso il vostro matrimonio.');
    expect(jobs[0]!.body).not.toContain(step.title);
  });

  it('steps can be added, reassigned and removed', async () => {
    const { g, m } = await pair();
    const p = await addProject(g, { type: 'ALTRO', title: 'Il cane' });
    expect(p.steps).toEqual([]);
    const a = await addStep(g, p.id, {
      title: 'Scegliere il nome',
      ownerId: m,
      dueLabel: 'gennaio',
    });
    expect(a.steps[0]).toMatchObject({
      title: 'Scegliere il nome',
      ownerId: m,
      dueLabel: 'gennaio',
    });
    const b = await addStep(m, p.id, { title: 'Comprare la cuccia' });
    expect(b.steps.map((x) => x.title)).toEqual(['Scegliere il nome', 'Comprare la cuccia']);
    const c = await updateStep(g, p.id, a.steps[0]!.id, { ownerId: null }, NOW);
    expect(c.steps[0]!.ownerId).toBeNull();
    const d = await deleteStep(g, p.id, a.steps[0]!.id);
    expect(d.steps.map((x) => x.title)).toEqual(['Comprare la cuccia']);
  });

  it('an owner outside the couple is refused', async () => {
    const { g } = await pair();
    const stranger = await makeUser('Luca');
    const p = await addProject(g, { type: 'ALTRO', title: 'Orto' });
    await expect(addStep(g, p.id, { title: 'Semi', ownerId: stranger })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });

  it("another couple's project reads as not found", async () => {
    const { g } = await pair();
    const p = await addProject(g, { type: 'CASA', title: 'Casa' });
    const x = await makeUser('Luca');
    const y = await makeUser('Sara');
    const other = await createCouple(x, NOW);
    await joinCouple(y, other.inviteCode, NOW);
    await expect(updateProject(x, p.id, { title: 'Mia' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(addStep(x, p.id, { title: 'Spiare' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(deleteProject(x, p.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('validates dates, titles and limits', async () => {
    const { g } = await pair();
    await expect(
      addProject(g, { type: 'VIAGGIO', title: 'Viaggio', targetDate: '2027-02-30' }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(addProject(g, { type: 'NAVE', title: 'Nave' })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(addProject(g, { type: 'CASA', title: '  ' })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    const p = await addProject(g, { type: 'VIAGGIO', title: 'Lisbona', targetDate: '2027-01-07' });
    expect(p.targetDate).toBe('2027-01-07');
    const cleared = await updateProject(g, p.id, { targetDate: null });
    expect(cleared.targetDate).toBeNull();
  });

  it('deleting a project removes its steps', async () => {
    const { g } = await pair();
    const p = await addProject(g, { type: 'MATRIMONIO', title: 'Matrimonio' });
    await deleteProject(g, p.id);
    expect(await testDb.projectStep.count()).toBe(0);
  });
});
