import { describe, expect, it } from 'vitest';
import { MOODS, combineSky, getQuestion, getQuestions } from './content';

describe('combineSky', () => {
  it('Giulia Sereno + Marco Stanco gives the mockup sky', () => {
    expect(combineSky('STANCO', 'SERENO')).toEqual({
      testo: 'Sereno, con qualche nuvola dolce',
      icona: 'cloud-sun',
    });
  });
  it('is symmetric and covers all 25 ordered pairs', () => {
    for (const a of MOODS)
      for (const b of MOODS) {
        expect(combineSky(a, b)).toEqual(combineSky(b, a));
        expect(combineSky(a, b).testo.length).toBeGreaterThan(0);
      }
  });
});

describe('questions', () => {
  it('ships 30 unique demo questions, all flagged for native review', () => {
    const qs = getQuestions();
    expect(qs).toHaveLength(30);
    expect(new Set(qs.map((q) => q.id)).size).toBe(30);
    expect(qs.every((q) => q.daRivedere)).toBe(true);
  });
  it('is sorted by ordine', () => {
    const ord = getQuestions().map((q) => q.ordine);
    expect(ord).toEqual([...ord].sort((a, b) => a - b));
  });
  it('keeps intimacy and conflicts out of the first week', () => {
    expect(
      getQuestions()
        .slice(0, 7)
        .every((q) => !['Intimità', 'Conflitti'].includes(q.registro)),
    ).toBe(true);
  });
  it('finds a question by id', () => {
    const first = getQuestions()[0]!;
    expect(getQuestion(first.id)).toEqual(first);
    expect(getQuestion('nope')).toBeUndefined();
  });
});
