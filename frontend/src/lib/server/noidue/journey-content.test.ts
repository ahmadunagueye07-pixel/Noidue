import { describe, expect, it } from 'vitest';
import { isJourneyTheme, journeySteps, journeyTitle, nextTheme } from './journey-content';

const THEMES = [
  'COMUNICAZIONE',
  'GRATITUDINE',
  'TEMPO_PER_NOI',
  'CASA',
  'MATRIMONIO',
  'VIAGGIO',
  'BEBE',
  'FUTURO',
] as const;
/** The six steps of the theme, the n-th time a couple meets it. */
const week = (theme: (typeof THEMES)[number], before: number) =>
  journeySteps(theme, before).slice(0, 6);

describe('journey content', () => {
  it.each(THEMES)('%s: seven evenings, the last one is the riepilogo', (theme) => {
    for (const before of [0, 1, 2, 3]) {
      const steps = journeySteps(theme, before);
      expect(steps).toHaveLength(7);
      expect(steps[6]!.t).toBe('Il vostro riepilogo');
      expect(new Set(steps.map((s) => s.t)).size).toBe(7);
      expect(journeyTitle(theme).length).toBeGreaterThan(0);
    }
  });

  it('a theme that comes back brings six new evenings', () => {
    for (const theme of THEMES) {
      const first = week(theme, 0);
      const second = week(theme, 1);
      expect(second.some((s) => first.some((f) => f.t === s.t || f.d === s.d))).toBe(false);
    }
    // The three themes every couple shares come back the most often.
    for (const theme of ['COMUNICAZIONE', 'GRATITUDINE', 'TEMPO_PER_NOI'] as const) {
      const all = [0, 1, 2, 3].flatMap((n) => week(theme, n));
      expect(new Set(all.map((s) => s.t)).size).toBe(24);
      expect(new Set(all.map((s) => s.d)).size).toBe(24);
      expect(week(theme, 4)).toEqual(week(theme, 0));
    }
  });

  it('short enough for one line of title and two of text, and for any couple', () => {
    const steps = THEMES.flatMap((t) => [0, 1, 2, 3].flatMap((n) => journeySteps(t, n)));
    for (const s of steps) {
      expect(s.t.length, s.t).toBeLessThanOrEqual(26);
      expect(s.d.length, s.d).toBeLessThanOrEqual(70);
      expect(`${s.t} ${s.d}`).not.toMatch(
        /l'altro|seduti|vicini|aiutati|grati\b|pronti|sposati|tutti e due|ognuno|soli\b|!/i,
      );
    }
  });

  it('matches the mockup: Comunicazione, day 3 « Mi è piaciuto quando… »', () => {
    expect(journeyTitle('COMUNICAZIONE')).toBe('Comunicazione');
    expect(journeySteps('COMUNICAZIONE')[2]!.t).toBe('Mi è piaciuto quando…');
  });

  it('recognises only known themes', () => {
    expect(isJourneyTheme('CASA')).toBe(true);
    expect(isJourneyTheme('toString')).toBe(false);
    expect(isJourneyTheme('')).toBe(false);
  });
});

describe('nextTheme', () => {
  it('the first journey is always Comunicazione', () => {
    expect(nextTheme([], ['CASA'])).toEqual({ theme: 'COMUNICAZIONE', fromProject: false });
  });

  it("then the couple's projects, in their order, once each", () => {
    expect(nextTheme(['COMUNICAZIONE'], ['CASA', 'VIAGGIO'])).toEqual({
      theme: 'CASA',
      fromProject: true,
    });
    expect(nextTheme(['COMUNICAZIONE', 'CASA'], ['CASA', 'VIAGGIO'])).toEqual({
      theme: 'VIAGGIO',
      fromProject: true,
    });
  });

  it('Studio, Nuova vita and Altro share « Il nostro domani », once', () => {
    expect(nextTheme(['COMUNICAZIONE'], ['STUDI', 'ALTRO']).theme).toBe('FUTURO');
    expect(nextTheme(['COMUNICAZIONE', 'FUTURO'], ['STUDI', 'ALTRO']).theme).toBe('GRATITUDINE');
  });

  it('without projects: the least-done theme, never the same one twice in a row', () => {
    expect(nextTheme(['COMUNICAZIONE'], [])).toEqual({ theme: 'GRATITUDINE', fromProject: false });
    expect(nextTheme(['COMUNICAZIONE', 'GRATITUDINE'], []).theme).toBe('TEMPO_PER_NOI');
    expect(nextTheme(['COMUNICAZIONE', 'GRATITUDINE', 'TEMPO_PER_NOI'], []).theme).toBe(
      'COMUNICAZIONE',
    );
  });

  it('never the theme just done, even when every count is equal', () => {
    expect(nextTheme(['GRATITUDINE', 'TEMPO_PER_NOI', 'COMUNICAZIONE'], []).theme).toBe(
      'GRATITUDINE',
    );
  });

  it('a project theme comes back in the rotation, still said to come from the projects', () => {
    const done = ['COMUNICAZIONE', 'CASA', 'GRATITUDINE', 'TEMPO_PER_NOI', 'COMUNICAZIONE'];
    expect(nextTheme([...done, 'GRATITUDINE', 'TEMPO_PER_NOI'], ['CASA'])).toEqual({
      theme: 'CASA',
      fromProject: true,
    });
  });
});
