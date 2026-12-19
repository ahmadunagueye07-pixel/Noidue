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
  it('ships the 360 questions of the cahier (§12), unique, all flagged for native review', () => {
    const qs = getQuestions();
    expect(qs).toHaveLength(360);
    expect(new Set(qs.map((q) => q.id)).size).toBe(360);
    expect(new Set(qs.map((q) => q.testo.toLowerCase())).size).toBe(360);
    expect(qs.every((q) => q.daRivedere)).toBe(true);
    const per: Record<string, number> = {};
    for (const q of qs) per[q.registro] = (per[q.registro] ?? 0) + 1;
    expect(per).toEqual({
      Quotidiano: 60,
      Futuro: 60,
      Ricordi: 50,
      Intimità: 50,
      Famiglia: 50,
      Conflitti: 50,
      Denaro: 40,
    });
  });
  it('keeps the first 30 days frozen, in their order', () => {
    expect(
      getQuestions()
        .slice(0, 30)
        .map((q) => q.id),
    ).toEqual(Array.from({ length: 30 }, (_, i) => `q${String(i + 1).padStart(3, '0')}`));
  });
  it('every theme is one of the archive filters of the app', () => {
    const TEMI = [
      'Comunicazione',
      'Desideri',
      'Famiglia',
      'Futuro',
      'Quotidiano',
      'Ricordi',
      'Sogni',
    ];
    expect(getQuestions().every((q) => TEMI.includes(q.tema))).toBe(true);
  });
  it('one question, one question mark; never a reproach', () => {
    for (const q of getQuestions()) {
      expect(q.testo.trim()).toMatch(/\?(\s.*)?$/);
      expect(q.testo).not.toMatch(/perché non (fai|mi) mai|colpa tua|sempre tu/i);
      expect(q.testo.length).toBeLessThan(140);
    }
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
