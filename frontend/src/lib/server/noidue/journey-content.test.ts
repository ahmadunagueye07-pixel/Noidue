import { describe, expect, it } from 'vitest';
import { isJourneyTheme, journeySteps, journeyTitle, nextTheme } from './journey-content';

describe('journey content', () => {
  it('seven evenings per theme, the last one is the riepilogo', () => {
    for (const theme of [
      'COMUNICAZIONE',
      'GRATITUDINE',
      'TEMPO_PER_NOI',
      'CASA',
      'MATRIMONIO',
      'VIAGGIO',
      'BEBE',
      'FUTURO',
    ] as const) {
      const steps = journeySteps(theme);
      expect(steps).toHaveLength(7);
      expect(steps[6]!.t).toBe('Il vostro riepilogo');
      expect(new Set(steps.map((s) => s.t)).size).toBe(7);
      expect(journeyTitle(theme).length).toBeGreaterThan(0);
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
