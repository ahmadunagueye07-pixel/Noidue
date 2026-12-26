import { describe, expect, it } from 'vitest';
import { MOODS, combineSky, getQuestion, getQuestions } from './content';
import type { JourneyTheme } from './journey-content';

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
    // Ordered by hand before the launch: a memory, a laugh, a dream, never the
    // same theme or the same first words twice in a row, nothing delicate
    // before the tenth evening. Do not reorder once couples have started.
    expect(
      getQuestions()
        .slice(0, 30)
        .map((q) => q.numero),
    ).toEqual([
      1, 43, 5, 4, 6, 271, 7, 120, 8, 9, 11, 2, 13, 14, 15, 10, 12, 16, 17, 18, 19, 22, 21, 20, 23,
      25, 24, 26, 28, 30,
    ]);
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
  it('speaks to either partner, whoever they are', () => {
    // « ti senti più ascoltato », « siamo stanchi », « ci siamo conosciuti »…
    // take a masculine for granted: a couple is not always one.
    const masculine =
      /\b(ascoltato|capito prima|desiderato|orgoglioso|stanchi|lontani|vicini|abbracciati|da soli|tutti e due|conosciuti|sostenuti|detti|capiti|innamorati|sposati|bambino)\b/i;
    for (const q of getQuestions()) expect(q.testo).not.toMatch(masculine);
  });
  it('does not always start the same way', () => {
    const qualE = getQuestions().filter((q) => /^Qual è/.test(q.testo)).length;
    expect(qualE).toBeLessThan(40);
  });
  it('every weekly journey has enough questions of its own', () => {
    const themes: JourneyTheme[] = [
      'COMUNICAZIONE',
      'GRATITUDINE',
      'TEMPO_PER_NOI',
      'CASA',
      'MATRIMONIO',
      'VIAGGIO',
      'BEBE',
      'FUTURO',
    ];
    for (const t of themes)
      expect(getQuestions().filter((q) => q.percorsi.includes(t)).length, t).toBeGreaterThan(25);
    expect(getQuestions().every((q) => q.percorsi.every((t) => themes.includes(t)))).toBe(true);
  });
  it('seasonal questions carry real days of the year', () => {
    const seasonal = getQuestions().filter((q) => q.periodo);
    expect(seasonal.length).toBeGreaterThan(10);
    for (const q of seasonal)
      for (const d of [q.periodo!.da, q.periodo!.a])
        expect(new Date(`2028-${d}T12:00:00Z`).toISOString().slice(5, 10), q.testo).toBe(d);
  });
  it('finds a question by id', () => {
    const first = getQuestions()[0]!;
    expect(getQuestion(first.id)).toEqual(first);
    expect(getQuestion('nope')).toBeUndefined();
  });
});
