import { describe, expect, it } from 'vitest';
import { amountText, changed, cycleInput, fundPatch, projectPatch, storyInput } from './noi-forms';

const today = '2026-12-19';

describe('changed: what my partner saved meanwhile is never put back', () => {
  const shown = { since: '2024-02-14' as string | null, city: 'Firenze' as string | null };
  it('only what I changed since the sheet opened', () => {
    expect(changed(shown, { since: '2024-02-14', city: 'Siena' })).toEqual({ city: 'Siena' });
    expect(changed(shown, { since: null, city: 'Firenze' })).toEqual({ since: null });
  });
  it('nothing changed → nothing to send', () => {
    expect(changed(shown, { ...shown })).toBeNull();
  });
});

describe('projectPatch', () => {
  const shown = { title: 'Lisbona', targetLabel: 'estate 2027', targetDate: null };
  it('the name alone leaves the date as it is now, and the other way round', () => {
    expect(projectPatch({ title: 'Porto', quando: 'estate 2027' }, shown)).toEqual({
      title: 'Porto',
    });
    // The label and the day always go together: never one of mine with one of theirs.
    expect(projectPatch({ title: 'Lisbona', quando: 'estate 2028' }, shown)).toEqual({
      targetLabel: 'estate 2028',
      targetDate: null,
    });
    expect(projectPatch({ title: 'Lisbona', quando: '14/02/2027' }, shown)).toEqual({
      targetLabel: '14/02/2027',
      targetDate: '2027-02-14',
    });
    expect(projectPatch({ title: 'Lisbona', quando: '' }, shown)).toEqual({
      targetLabel: null,
      targetDate: null,
    });
  });
  it('nothing changed → nothing to send', () => {
    expect(projectPatch({ title: 'Lisbona', quando: ' estate 2027 ' }, shown)).toBeNull();
    const dated = { title: 'Lisbona', targetLabel: null, targetDate: '2027-02-14' };
    expect(projectPatch({ title: 'Lisbona', quando: '14/02/2027' }, dated)).toBeNull();
  });
});

describe('storyInput', () => {
  it('a past date and a city', () => {
    expect(storyInput('14/02/2024', ' Firenze ', today)).toEqual({
      ok: true,
      value: { since: '2024-02-14', city: 'Firenze' },
    });
  });
  it('empty fields clear them', () => {
    expect(storyInput('', '  ', today)).toEqual({ ok: true, value: { since: null, city: null } });
  });
  it('refuses a day that does not exist or has not come yet', () => {
    for (const bad of ['31/02/2024', '01/01/2027', 'ieri'])
      expect(storyInput(bad, '', today)).toEqual({
        ok: false,
        error: 'Scrivi una data passata, per esempio 14/02/2024.',
      });
  });
  it('a long city is cut at 40 characters', () => {
    const r = storyInput('', 'x'.repeat(60), today);
    expect(r.ok && r.value.city?.length).toBe(40);
  });
});

describe('cycleInput', () => {
  it('a recent start and a length between 21 and 40', () => {
    expect(cycleInput('21/11/2026', 28, today)).toEqual({
      ok: true,
      value: { lastStart: '2026-11-21', length: 28 },
    });
  });
  it('refuses a future, impossible or too old start', () => {
    for (const bad of ['20/12/2026', '30/02/2026', '01/01/2025', ''])
      expect(cycleInput(bad, 28, today).ok).toBe(false);
    expect(cycleInput('21/11/2026', 45, today).ok).toBe(false);
  });
});

describe('fundPatch', () => {
  const fund = { goalCents: 800_000, savedCents: 240_000 };
  const form = { add: '', goal: '8.000', total: '', correcting: false };

  it('adding an amount uses the atomic add', () => {
    expect(fundPatch({ ...form, add: '150' }, fund)).toEqual({
      ok: true,
      value: { addCents: 15_000 },
    });
  });

  it('changing the goal, or removing it', () => {
    expect(fundPatch({ ...form, goal: '9.000,50' }, fund)).toEqual({
      ok: true,
      value: { goalCents: 900_050 },
    });
    expect(fundPatch({ ...form, goal: '' }, fund)).toEqual({
      ok: true,
      value: { goalCents: null },
    });
  });

  it('correcting the total replaces it', () => {
    expect(fundPatch({ ...form, correcting: true, total: '2.000', add: '50' }, fund)).toEqual({
      ok: true,
      value: { savedCents: 200_000 },
    });
  });

  it('nothing changed → nothing to send', () => {
    expect(fundPatch(form, fund)).toEqual({ ok: true, value: null });
    expect(fundPatch({ ...form, correcting: true, total: '2.400' }, fund)).toEqual({
      ok: true,
      value: null,
    });
  });

  it('refuses what is not an amount, and zero to add', () => {
    for (const f of [
      { ...form, add: 'abc' },
      { ...form, add: '0' },
      { ...form, goal: '0' },
      { ...form, goal: '12,345' },
      { ...form, correcting: true, total: '-5' },
    ])
      expect(fundPatch(f, fund)).toEqual({
        ok: false,
        error: 'Scrivi un importo, per esempio 1.280,50.',
      });
  });

  it('a new fund starts from a goal', () => {
    expect(
      fundPatch(
        { add: '100', goal: '3.000', total: '', correcting: false },
        { goalCents: null, savedCents: 0 },
      ),
    ).toEqual({ ok: true, value: { addCents: 10_000, goalCents: 300_000 } });
  });
});

describe('amountText', () => {
  it('prefills a field the way people type', () => {
    expect(amountText(800_000)).toBe('8.000');
    expect(amountText(128_050)).toBe('1.280,50');
    expect(amountText(null)).toBe('');
  });
});
