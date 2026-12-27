import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { addDays } from './day';
import { cleanHalf, HALF_MAX, PROMPTS, weekPrompt, wholeOf } from './sentence-content';

describe('beginnings and ends', () => {
  it('are numbered in order: only ever add to the end, a sentence written keeps its words', () => {
    expect(PROMPTS.length).toBeGreaterThanOrEqual(53);
    expect(PROMPTS.map((p) => p.id)).toEqual(
      PROMPTS.map((_, i) => `f${String(i + 1).padStart(2, '0')}`),
    );
  });

  it('fit together whatever is written in between', () => {
    for (const { start, end } of PROMPTS) {
      expect(start, start).toMatch(/^[A-Z]/);
      expect(end, end).toMatch(/^[a-z]/);
      for (const words of [start, end]) {
        expect(words, words).toBe(words.trim());
        // Straight apostrophes, and no punctuation where the person goes on.
        expect(words, words).toMatch(/^[a-zà-ü' ,]+[a-zà-ü]$/i);
      }
    }
  });

  it('are never the same twice', () => {
    for (const part of ['start', 'end'] as const)
      expect(new Set(PROMPTS.map((p) => p[part])).size).toBe(PROMPTS.length);
  });
});

describe('the sentence of a week', () => {
  it('on 28 December 2026 begins with « Quando torni a casa, io »', () => {
    expect(weekPrompt('2026-12-28')).toEqual({
      prompt: { id: 'f52', start: 'Quando torni a casa, io', end: 'perché tu' },
      openerBegins: true,
    });
  });

  it('is another one all year long, and each comes back in its season', () => {
    const start = (monday: string) => weekPrompt(monday).prompt.start;
    const year = Array.from({ length: 52 }, (_, i) => start(addDays('2026-12-28', 7 * i)));
    expect(new Set(year).size).toBe(52);
    expect(start('2027-07-05')).toBe("D'estate noi");
    expect(start('2027-12-20')).toBe('A Natale noi due');
    expect(start('2028-12-25')).toBe('A Natale noi due');
  });

  it('changes every week, and so does who begins', () => {
    const turn = PROMPTS.length;
    const weeks = Array.from({ length: 2 * turn }, (_, i) =>
      weekPrompt(addDays('2026-12-28', 7 * i)),
    );
    expect(new Set(weeks.slice(0, turn).map((w) => w.prompt.id)).size).toBe(turn);
    weeks.forEach((w, i) => {
      if (i) expect(w.openerBegins).toBe(!weeks[i - 1]!.openerBegins);
    });
    // The same words come back once all have been given, with the roles swapped.
    weeks.slice(turn).forEach((w, i) => {
      expect(w).toEqual({ ...weeks[i], openerBegins: !weeks[i]!.openerBegins });
    });
  });
});

describe('a half', () => {
  it.each([
    ["metto su l'acqua per la pasta", "metto su l'acqua per la pasta"],
    ['  una   risata. ', 'una risata'],
    ['…e poi dormo!', 'e poi dormo'],
    [', che ridi,', 'che ridi'],
    ['abbiamo riso tanto?!', 'abbiamo riso tanto'],
    ['Tiramisù', 'Tiramisù'],
    ['un caffè (doppio)', 'un caffè (doppio)'],
    ['🧡', '🧡'],
  ])('« %s » goes into the sentence as « %s »', (text, half) => {
    expect(cleanHalf(text)).toBe(half);
  });

  it('is one short line: anything else is refused', () => {
    for (const text of ['', '   ', '…', '?!', 'due\nrighe', 'due\u2028righe', 'a'.repeat(47)])
      expect(cleanHalf(text), JSON.stringify(text)).toBeNull();
    expect(HALF_MAX).toBe(46);
    expect(cleanHalf('a'.repeat(46))).toBe('a'.repeat(46));
  });

  it('has the same length in the app, whose field stops there', () => {
    const app = readFileSync(path.resolve(process.cwd(), '../mobile/src/lib/frase.ts'), 'utf8');
    expect(app).toContain(`export const HALF_MAX = ${HALF_MAX};`);
  });
});

describe('the whole', () => {
  it('reads as one sentence', () => {
    const { prompt } = weekPrompt('2026-12-28');
    expect(
      wholeOf(prompt, "metto su l'acqua per la pasta", 'hai sempre qualcosa da raccontarmi'),
    ).toBe(
      "Quando torni a casa, io metto su l'acqua per la pasta, perché tu hai sempre qualcosa da raccontarmi.",
    );
  });
});
