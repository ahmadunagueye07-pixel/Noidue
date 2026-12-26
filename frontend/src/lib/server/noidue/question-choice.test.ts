// Le choix de la question du soir, vérifié sur des années entières.
import { describe, expect, it } from 'vitest';
import { getProjectQuestion, getQuestion, getQuestions, type Question } from './content';
import { addDays } from './day';
import { nextTheme, type JourneyTheme } from './journey-content';
import {
  chooseQuestion,
  FROZEN_EVENINGS,
  inSeason,
  LOOK_ALIKE_GAP,
  lookAlike,
  openingOf,
} from './question-choice';
import type { ProjectType } from './types';

interface Evening {
  day: string;
  theme: JourneyTheme;
  q: Question;
}

/** One couple, evening after evening, with a new journey every seven days. */
function live(start: string, types: ProjectType[], evenings: number): Evening[] {
  const journeys: JourneyTheme[] = [];
  const out: Evening[] = [];
  for (let i = 0; i < evenings; i++) {
    if (i % 7 === 0) journeys.push(nextTheme(journeys, types).theme);
    const theme = journeys[journeys.length - 1]!;
    const day = addDays(start, i);
    const asked = out.map((e) => e.q.id);
    out.push({ day, theme, q: chooseQuestion(asked, { day, theme }) });
  }
  return out;
}

const delicate = (q: Question) => q.registro === 'Intimità' || q.registro === 'Conflitti';
const pairs = (evenings: Evening[]) =>
  evenings.slice(1).map((e, i): [Question, Question] => [evenings[i]!.q, e.q]);

const COUPLES: [string, Evening[]][] = [
  ['senza progetti, da gennaio', live('2027-01-10', [], 360)],
  ['casa e viaggio, da giugno', live('2027-06-01', ['CASA', 'VIAGGIO'], 360)],
  ['matrimonio e bebè, da ottobre', live('2027-10-20', ['MATRIMONIO', 'BEBE'], 360)],
];

describe.each(COUPLES)('un anno di domande: %s', (_name, year) => {
  it('never asks a question twice before the 360 are used up', () => {
    expect(new Set(year.map((e) => e.q.id)).size).toBe(360);
  });

  it('starts with the same thirty evenings for everyone', () => {
    const frozen = getQuestions().slice(0, FROZEN_EVENINGS);
    expect(year.slice(0, FROZEN_EVENINGS).map((e) => e.q.id)).toEqual(frozen.map((q) => q.id));
  });

  it('never the same theme, nor the same first words, two evenings running', () => {
    // The very last evenings of the year take what is left.
    for (const [before, tonight] of pairs(year.slice(0, 340))) {
      expect(tonight.tema, tonight.testo).not.toBe(before.tema);
      expect(openingOf(tonight.testo), tonight.testo).not.toBe(openingOf(before.testo));
    }
  });

  it('keeps two delicate questions apart, and none in the first week', () => {
    expect(year.slice(0, 7).some((e) => delicate(e.q))).toBe(false);
    for (const [before, tonight] of pairs(year.slice(0, 340)))
      expect(delicate(before) && delicate(tonight), tonight.testo).toBe(false);
  });

  it('waits two months before the most intimate questions', () => {
    expect(year.slice(0, 60).some((e) => e.q.livello === 3)).toBe(false);
  });

  it('keeps look-alikes weeks apart', () => {
    const evenings = year.slice(FROZEN_EVENINGS, 300);
    evenings.forEach((e, i) => {
      const recent = evenings.slice(Math.max(0, i - LOOK_ALIKE_GAP), i);
      const twin = recent.find((r) => lookAlike(r.q, e.q));
      expect(twin && `${twin.q.testo} / ${e.q.testo}`).toBeUndefined();
    });
  });

  it('follows the theme of the week on about every other evening', () => {
    // After half a year some themes have used up their questions.
    for (let week = 5; week < 26; week++) {
      const evenings = year.slice(week * 7, week * 7 + 7);
      const onTheme = evenings.filter((e) => e.q.percorsi.includes(e.theme)).length;
      expect(onTheme, `settimana ${week + 1}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('asks seasonal questions in their season', () => {
    const seasonal = year.slice(FROZEN_EVENINGS, 330).filter((e) => e.q.periodo);
    expect(seasonal.length).toBeGreaterThanOrEqual(6);
    for (const e of seasonal) expect(inSeason(e.q, e.day), `${e.day} ${e.q.testo}`).toBe(true);
  });
});

describe('chooseQuestion', () => {
  const theme = 'COMUNICAZIONE';
  it('gives both phones the same question', () => {
    const asked = COUPLES[1]![1].slice(0, 100).map((e) => e.q.id);
    const tonight = { day: '2027-09-09', theme } as const;
    expect(chooseQuestion(asked, tonight)).toEqual(chooseQuestion([...asked], tonight));
  });
  it('ignores the « Ne parliamo » evenings and questions that no longer exist', () => {
    const extra = [getProjectQuestion('CASA').id, 'q999'];
    const [first, second] = getQuestions();
    expect(chooseQuestion(extra, { day: '2027-03-01', theme }).id).toBe(first!.id);
    expect(chooseQuestion([first!.id, ...extra], { day: '2027-03-02', theme }).id).toBe(second!.id);
  });
  it('works without a journey', () => {
    const asked = getQuestions()
      .slice(0, 40)
      .map((q) => q.id);
    const q = chooseQuestion(asked, { day: '2027-03-01', theme: null });
    expect(asked).not.toContain(q.id);
  });
  it('starts a second year with what was asked longest ago', () => {
    const year = COUPLES[0]![1].map((e) => e.q.id);
    const second: string[] = [];
    for (let i = 0; i < 30; i++) {
      const day = addDays('2028-01-05', i);
      second.push(chooseQuestion([...year, ...second], { day, theme }).id);
    }
    expect(new Set(second).size).toBe(30);
    for (const id of second) expect(year.lastIndexOf(id)).toBeLessThan(180);
  });
  it('a Christmas question by Christmas, never one in July', () => {
    const asked = getQuestions()
      .filter((q) => !q.periodo)
      .slice(0, 60)
      .map((q) => q.id);
    const inDecember = chooseQuestion(asked, { day: '2027-12-20', theme });
    expect(inDecember.testo).toMatch(/Natale/);
    const july = [...asked];
    for (let i = 0; i < 31; i++) {
      const q = chooseQuestion(july, { day: addDays('2027-07-01', i), theme });
      expect(q.testo).not.toMatch(/Natale|Pasqua|Sanremo/);
      july.push(q.id);
    }
  });
});

describe('inSeason', () => {
  const natale = getQuestions().find((q) => /nostro Natale più bello/.test(q.testo))!;
  const estate = getQuestions().find((q) => /Quale nostra estate/.test(q.testo))!;
  it('reads a period inside the year and one over New Year', () => {
    expect(natale.periodo).toEqual({ da: '12-14', a: '01-06' });
    expect(['2027-12-14', '2027-12-31', '2028-01-06'].every((d) => inSeason(natale, d))).toBe(true);
    expect(['2027-12-13', '2028-01-07', '2027-08-15'].some((d) => inSeason(natale, d))).toBe(false);
    expect(inSeason(estate, '2027-08-15')).toBe(true);
    expect(inSeason(estate, '2027-12-31')).toBe(false);
    expect(inSeason(getQuestion('q001')!, '2027-08-15')).toBe(false);
  });
});

describe('openingOf', () => {
  it('hears « Qual è » and « Quale » as the same start', () => {
    expect(openingOf('Qual è il ricordo più piccolo?')).toBe('quale');
    expect(openingOf('Quale canzone ti fa pensare a noi?')).toBe('quale');
    expect(openingOf("Com'è il tuo caffè perfetto?")).toBe('come');
    expect(openingOf('Ti ricordi il primo film?')).toBe('ricordi');
    expect(openingOf('Domenica di pioggia: come la passeresti?')).toBe('domenica');
  });
});
