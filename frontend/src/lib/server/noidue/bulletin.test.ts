import { describe, expect, it } from 'vitest';
import bollettino from '../../../../content/bollettino.it.json';
import { bulletinOf, skyOf } from './bulletin';
import type { Mood } from './content';
import { addDays } from './day';
import type { HeartDay } from './filo';

const MONDAY = '2027-01-11';
const MOODS: Record<string, Mood> = {
  S: 'SERENO',
  F: 'FELICE',
  T: 'STANCO',
  P: 'PIOVOSO',
  X: 'TEMPESTOSO',
};

/** « SF » : the weather of the two of them, evening by evening; « - » none. */
function week(...evenings: string[]): HeartDay[] {
  const one = (c: string | undefined) => ({ mood: MOODS[c ?? '-'] ?? null, crossed: true });
  return Array.from({ length: 7 }, (_, i) => {
    const e = evenings[i] ?? '--';
    return { day: addDays(MONDAY, i), left: one(e[0]), right: one(e[1]) };
  });
}
const text = (...evenings: string[]) => bulletinOf(week(...evenings), MONDAY, MONDAY).text;

describe('il cielo di un giorno', () => {
  it('is the one of the two of them, and a rainbow when rain meets the sun', () => {
    const sky = (e: string) => skyOf(week(e)[0]!);
    expect(['SF', 'FF', 'ST', 'TF'].map(sky)).toEqual(['sole', 'sole', 'sole', 'sole']);
    expect(['SP', 'PF'].map(sky)).toEqual(['arcobaleno', 'arcobaleno']);
    expect(['TT', 'T-'].map(sky)).toEqual(['nuvole', 'nuvole']);
    expect(['PP', 'PT', '-P'].map(sky)).toEqual(['pioggia', 'pioggia', 'pioggia']);
    expect(['XX', 'XF', 'TX', 'PX', 'X-'].map(sky)).toEqual(Array(5).fill('tempesta'));
    expect(sky('--')).toBeNull();
    expect(sky('F-')).toBe('sole');
  });
});

describe('il bollettino della domenica', () => {
  it('tells the week as it was shown to them', () => {
    expect(text('SF', 'FS', 'TS', 'XX', 'FT', 'SF', 'FS')).toBe(
      'Quasi sempre sereno, con una tempesta giovedì. Poi è tornato il sole.',
    );
  });

  it('a variable week, and how it ended', () => {
    expect(text('PP', 'XF', 'TT', 'SF', 'FF', 'SS', 'SF')).toBe(
      'Settimana variabile, con una tempesta martedì. Schiarite da giovedì.',
    );
    expect(text('SF', 'XX', 'SF', 'XF', 'PP', 'SF', 'PT')).toBe(
      'Settimana variabile, con due temporali, martedì e giovedì. Per fortuna, un ombrello basta per due.',
    );
    expect(text('PF', 'SF', 'SP', 'SF', 'PF', 'SF', 'SF')).toBe(
      'Settimana variabile, con più di un arcobaleno.',
    );
  });

  it('sun all week, or each time they looked', () => {
    expect(text('SF', 'SF', 'SF', 'SF', 'SF', 'SF', 'SF')).toBe('Sole per tutta la settimana.');
    expect(text('SF', '--', 'S-')).toBe('Sole, ogni volta che avete guardato il cielo.');
    expect(text('--', 'SF')).toBe("Martedì c'era il sole.");
  });

  it('a hard week is told gently', () => {
    expect(text('XX', 'XT', 'PX', 'TT', 'PP', 'TT', 'XX')).toBe(
      'Settimana mossa, con più di un temporale. E le tempeste passano.',
    );
    expect(text('PP', 'PT', 'TP', 'PP')).toBe(
      'Settimana di pioggia. Per fortuna, un ombrello basta per due.',
    );
    expect(text('TT', 'TT', 'TT')).toBe("Settimana di nuvole leggere. Poi, un po' di riposo.");
  });

  it('without any sun, the heavier sky only gives its name to its own days', () => {
    expect(text('TT', 'PP', 'TT')).toBe(
      "Settimana di nuvole, con un po' di pioggia martedì. Poi, un po' di riposo.",
    );
    expect(text('PF', 'PF', 'TT', 'PS')).toBe(
      'Settimana di arcobaleni, con qualche nuvola mercoledì. Poi è tornato il sole.',
    );
    expect(text('TT', 'TT', 'TT', 'PF')).toBe(
      'Settimana di nuvole leggere, con un arcobaleno giovedì. Poi è tornato il sole.',
    );
    expect(text('--', '--', '--', 'XX')).toBe('Una tempesta giovedì. E le tempeste passano.');
    expect(text('SP')).toBe('Un arcobaleno lunedì.');
  });

  it('no weather at all', () => {
    expect(text()).toBe('Una settimana senza meteo: sono bastate le parole.');
  });

  it('every possible week makes one or two clean sentences, without a reproach', () => {
    const skies = ['--', 'SF', 'PF', 'TT', 'PP', 'XX'];
    // Each day under each sky, made once: there are 279 936 weeks to read.
    const under = skies.map((e) => week(...Array<string>(7).fill(e)));
    const later = addDays(MONDAY, 14);
    const seen = new Set<string>();
    for (let n = 0; n < skies.length ** 7; n++) {
      let rest = n;
      const days = Array.from({ length: 7 }, (_, i) => {
        const day = under[rest % skies.length]![i]!;
        rest = Math.floor(rest / skies.length);
        return day;
      });
      seen.add(bulletinOf(days, MONDAY, later).text);
    }
    expect(seen.size).toBeGreaterThan(100);
    const wrong = [...seen].filter(
      (t) =>
        !/^[A-ZÈ][^.]*\.( [A-ZÈ][^.]*\.)?$/.test(t) ||
        t.length > 110 ||
        /undefined|null|[!’]| {2}|\d| ,|,,|manc|pecc|solo voi|su sette/i.test(t),
    );
    expect(wrong).toEqual([]);
  });

  it('forecast and gesture are the same for both, and stay one week only', () => {
    const days = week('SF');
    const on = (today: string) => bulletinOf(days, MONDAY, today);
    const sunday = on('2027-01-17');
    expect(sunday.forecast).toMatch(/^[a-zè].*[^.]$/);
    expect(sunday.gesture).toMatch(/^[a-zè].*[^.]$/);
    expect(on('2027-01-18')).toEqual(sunday);
    expect(on('2027-01-24')).toEqual(sunday);
    expect(on('2027-01-25')).toEqual({ text: sunday.text, forecast: null, gesture: null });
  });

  it('next week has other words', () => {
    const next = addDays(MONDAY, 7);
    const a = bulletinOf(week('SF'), MONDAY, MONDAY);
    const b = bulletinOf(week('SF'), next, next);
    expect(b.forecast).not.toBe(a.forecast);
    expect(b.gesture).not.toBe(a.gesture);
  });

  it('its content is ready to be printed, and speaks to anyone', () => {
    const all = [...bollettino.previsioni, ...bollettino.gesti];
    expect(new Set(all).size).toBe(all.length);
    for (const s of all) {
      expect(s).toMatch(/^[a-zè]/);
      expect(s).not.toMatch(
        /[.!’]$|[!’]|\b(lui|lei|marito|moglie|fidanzat[oa]|stanc[oa]|vicini)\b/i,
      );
      expect(s.length).toBeLessThanOrEqual(60);
    }
  });
});
