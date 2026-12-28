import { describe, expect, it } from 'vitest';
import type { LifeProjectDTO, MoodBlock, WeekDay } from '../api/types';
import {
  celebrationText,
  cycleView,
  dayDetail,
  eveningsLine,
  financeView,
  fundLine,
  fundPct,
  gestureBox,
  hasFund,
  moodRow,
  nextStepLine,
  ownerBadge,
  projectProgress,
  quandoText,
  skyView,
  storyLine,
  storyNumbers,
  targetFromQuando,
  weekHint,
  weekLetter,
} from './noi';

const step = (id: string, done: boolean, ownerId: string | null = null) => ({
  id,
  title: id,
  ownerId,
  dueLabel: null,
  done,
});

const project = (p: Partial<LifeProjectDTO> = {}): LifeProjectDTO => ({
  id: 'p1',
  type: 'MATRIMONIO',
  title: 'Matrimonio',
  targetLabel: null,
  firstStep: null,
  targetDate: null,
  goalCents: null,
  savedCents: 0,
  discuss: false,
  steps: [],
  ...p,
});

const day = (d: Partial<WeekDay>): WeekDay => ({
  day: '2026-12-14',
  label: 'LUN',
  mine: null,
  partner: null,
  sky: null,
  isToday: false,
  ...d,
});

const block = (m: Partial<MoodBlock>): MoodBlock => ({
  mine: null,
  partner: null,
  sky: null,
  partnerLow: false,
  week: [],
  ...m,
});

describe('projectProgress', () => {
  it('counts done steps, rounds the percentage, points at the first step to do', () => {
    const p = project({
      steps: [
        step('a', true),
        step('b', true),
        step('c', false),
        ...'defghi'.split('').map((x) => step(x, false)),
      ],
    });
    expect(projectProgress(p)).toEqual({
      done: 2,
      total: 9,
      pct: 22,
      label: '2 di 9 tappe',
      current: 2,
    });
  });

  it('a step done out of order does not move the current one', () => {
    const p = project({ steps: [step('a', false), step('b', true)] });
    expect(projectProgress(p).current).toBe(0);
  });

  it('no steps, and all done', () => {
    expect(projectProgress(project())).toMatchObject({
      total: 0,
      label: 'Nessuna tappa, per ora',
      current: -1,
    });
    const done = projectProgress(project({ steps: [step('a', true)] }));
    expect(done).toMatchObject({ pct: 100, current: -1, label: '1 di 1 tappa' });
  });
});

describe('nextStepLine', () => {
  it('names the first step still to do: the closed card says what comes next', () => {
    const p = project({
      steps: [
        { ...step('a', true), title: 'Budget' },
        { ...step('b', false), title: 'Mutuo' },
        { ...step('c', false), title: 'Visite' },
      ],
    });
    expect(nextStepLine(p)).toBe('Prossima tappa: Mutuo');
  });

  it('says it when everything is done, and nothing before the first step', () => {
    expect(nextStepLine(project({ steps: [step('a', true)] }))).toBe(
      'Tutte le tappe sono fatte. Che bello.',
    );
    expect(nextStepLine(project())).toBeNull();
  });
});

describe('fund', () => {
  it('reads like the mockup', () => {
    const p = project({ goalCents: 800_000, savedCents: 240_000 });
    expect(hasFund(p)).toBe(true);
    expect(fundLine(p)).toBe('Fondo matrimonio · 2.400\u00a0€ di 8.000\u00a0€');
    expect(fundPct(p)).toBe(30);
  });

  it('without a goal, the amount alone; above the goal, the bar stops at 100', () => {
    expect(fundLine(project({ type: 'VIAGGIO', savedCents: 84_000 }))).toBe(
      'Fondo viaggio · 840\u00a0€',
    );
    expect(fundPct(project({ savedCents: 84_000 }))).toBe(0);
    expect(fundPct(project({ goalCents: 100, savedCents: 500 }))).toBe(100);
    expect(hasFund(project())).toBe(false);
  });

  it('finances add up every fund', () => {
    expect(
      financeView([
        project({ savedCents: 240_000, goalCents: 800_000 }),
        project({ id: 'p2', savedCents: 84_000 }),
      ]),
    ).toEqual({ amount: '3.240\u00a0€', line: 'messi da parte per i vostri progetti' });
    expect(financeView([project()])).toEqual({
      amount: null,
      line: 'Ancora nessun fondo: apritelo da un progetto.',
    });
  });
});

describe('ownerBadge', () => {
  const me = { id: 'g', firstName: 'Giulia' };
  const partner = { id: 'm', firstName: 'Marco' };
  it('names who takes care of it', () => {
    expect(ownerBadge(null, me, partner)).toEqual({ label: 'Insieme', tone: 'together' });
    expect(ownerBadge('g', me, partner)).toEqual({ label: 'Giulia', tone: 'me' });
    expect(ownerBadge('m', me, partner)).toEqual({ label: 'Marco', tone: 'partner' });
    expect(ownerBadge('x', me, partner)).toEqual({ label: 'Insieme', tone: 'together' });
  });
});

describe('quando', () => {
  it('an exact date becomes the countdown date, anything else stays words', () => {
    expect(targetFromQuando(' 14/02/2027 ')).toEqual({
      targetLabel: '14/02/2027',
      targetDate: '2027-02-14',
    });
    expect(targetFromQuando('estate 2028')).toEqual({
      targetLabel: 'estate 2028',
      targetDate: null,
    });
    expect(targetFromQuando('   ')).toEqual({ targetLabel: null, targetDate: null });
    expect(targetFromQuando('31/02/2027')).toEqual({
      targetLabel: '31/02/2027',
      targetDate: null,
    });
  });

  it('edits start from what was written', () => {
    expect(quandoText(project({ targetLabel: 'estate 2028' }))).toBe('estate 2028');
    expect(quandoText(project({ targetDate: '2027-06-12' }))).toBe('12/06/2027');
    expect(quandoText(project())).toBe('');
  });
});

describe('moodRow', () => {
  it('one line a person: the mood, or that it is still to come', () => {
    expect(moodRow('Marco', 'STANCO')).toEqual({
      text: 'Stanco',
      a11y: 'Marco, oggi: Stanco',
    });
    expect(moodRow('Marco', null)).toEqual({
      text: 'Non ancora',
      a11y: 'Marco, oggi: non ancora',
    });
  });
});

describe('weekHint', () => {
  const today = day({ day: '2026-12-16', isToday: true, mine: 'SERENO' });
  it('tells that a past day can be touched, once there is one to see again', () => {
    expect(weekHint([day({ mine: 'FELICE' }), today])).toBe('Tocca un giorno per rivederlo.');
    expect(weekHint([day({ partner: 'FELICE' }), today])).toBe('Tocca un giorno per rivederlo.');
  });

  it('stays quiet on a first day, or when the days behind are empty', () => {
    expect(weekHint([today, day({ day: '2026-12-17' })])).toBeNull();
    expect(weekHint([day({}), today])).toBeNull();
    expect(weekHint([])).toBeNull();
  });
});

describe('week', () => {
  it('one letter per day', () => {
    expect(['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM'].map((l) => weekLetter(l))).toEqual([
      'L',
      'M',
      'M',
      'G',
      'V',
      'S',
      'D',
    ]);
  });

  it('a past day shows both moods and its sky', () => {
    const d = day({
      mine: 'FELICE',
      partner: 'SERENO',
      sky: { testo: 'Sereno e luminoso: bella serata in vista', icona: 'sun' },
    });
    expect(dayDetail(d, 'Giulia', 'Marco')).toEqual({
      title: 'Lunedì 14',
      line: 'Giulia: Felice · Marco: Sereno',
      sky: 'Sereno e luminoso: bella serata in vista',
    });
  });

  it('today, while a mood is missing', () => {
    const mine = day({ day: '2026-12-19', label: 'SAB', isToday: true, partner: 'STANCO' });
    expect(dayDetail(mine, 'Giulia', 'Marco')).toEqual({
      title: 'Oggi, sabato 19',
      line: 'Giulia: non ancora · Marco: Stanco',
      sky: 'Il cielo arriva quando scegli il tuo meteo.',
    });
    const theirs = day({ day: '2026-12-19', label: 'SAB', isToday: true, mine: 'SERENO' });
    expect(dayDetail(theirs, 'Giulia', 'Marco').sky).toBe(
      'Il cielo arriva quando anche Marco sceglie il suo.',
    );
  });

  it('a past day with a missing mood stays quiet', () => {
    expect(dayDetail(day({ mine: 'SERENO' }), 'Giulia', 'Marco')).toEqual({
      title: 'Lunedì 14',
      line: 'Giulia: Sereno · Marco: —',
      sky: 'Nessun cielo, quel giorno.',
    });
  });
});

describe('skyView', () => {
  const sky = { testo: 'Sereno, con qualche nuvola dolce', icona: 'cloud-sun' };
  it("today's sky when both have chosen", () => {
    expect(skyView(block({ sky }))).toEqual({ title: sky.testo, icon: 'cloud-sun', dim: false });
  });
  it("otherwise yesterday's, dimmed", () => {
    const week = [
      day({ sky: { testo: 'Sole pieno, per voi due', icona: 'sun' } }),
      day({ day: '2026-12-15', label: 'MAR', isToday: true }),
    ];
    expect(skyView(block({ week }))).toEqual({
      title: 'Ieri: Sole pieno, per voi due',
      icon: 'sun',
      dim: true,
    });
  });
  it('on a Monday without a sky, a soft placeholder', () => {
    expect(skyView(block({ week: [day({ isToday: true })] }))).toEqual({
      title: 'Il cielo si sta formando',
      icon: 'cloud-sun',
      dim: true,
    });
    expect(skyView(null).dim).toBe(true);
  });
});

describe('gestureBox', () => {
  it('only when the partner is low; first in the card when both are', () => {
    expect(gestureBox(block({ partner: 'SERENO', mine: 'PIOVOSO' }))).toBeNull();
    expect(gestureBox(block({ partner: 'STANCO', mine: 'SERENO' }))).toBe('normal');
    expect(gestureBox(block({ partner: 'STANCO' }))).toBe('normal');
    expect(gestureBox(block({ partner: 'STANCO', mine: 'PIOVOSO' }))).toBe('hero');
    expect(gestureBox(null)).toBeNull();
  });
});

describe('storyLine', () => {
  it('together since, and the city', () => {
    expect(storyLine('2025-08-10', 'Firenze', '2026-12-19')).toBe(
      'Insieme da 1 anno e 4 mesi · Firenze',
    );
    expect(storyLine('2025-08-10', null, '2026-12-19')).toBe('Insieme da 1 anno e 4 mesi');
    expect(storyLine(null, ' Firenze ', '2026-12-19')).toBe('Firenze');
    expect(storyLine(null, null, '2026-12-19')).toBeNull();
  });
});

describe('storyNumbers', () => {
  const t = (evenings: number, flame: number, daysTogether = 12) => ({
    day: '2026-12-26',
    couple: { daysTogether, evenings },
    flame: flame
      ? {
          days: flame,
          streak: flame,
          todayDone: true,
          atRisk: false,
          mePresent: true,
          partnerPresent: true,
        }
      : null,
  });

  it('nothing to count before the first evening', () => {
    expect(storyNumbers(t(0, 1), '2024-02-14')).toEqual([]);
  });

  it('the days of the story when we know them, the days on Noidue otherwise', () => {
    expect(storyNumbers(t(9, 4), '2024-02-14')).toEqual([
      { n: '1.046', label: 'giorni insieme' },
      { n: '9', label: 'serate condivise' },
      { n: '4', label: 'giorni di fiamma' },
    ]);
    expect(storyNumbers(t(9, 4), null)[0]).toEqual({ n: '12', label: 'giorni su Noidue' });
    expect(storyNumbers(t(1, 1, 1), null)).toEqual([
      { n: '1', label: 'giorno su Noidue' },
      { n: '1', label: 'serata condivisa' },
      { n: '1', label: 'giorno di fiamma' },
    ]);
    // « Insieme da oggi » is a first day, never a zero.
    expect(storyNumbers(t(1, 1), '2026-12-26')[0]).toEqual({ n: '1', label: 'giorno insieme' });
  });

  it('a flame that is out is not shown as a zero', () => {
    expect(storyNumbers(t(9, 0), null).map((x) => x.label)).toEqual([
      'giorni su Noidue',
      'serate condivise',
    ]);
  });

  it('the evenings to read again', () => {
    expect(eveningsLine(1)).toBe('La prima è già qui, da rileggere quando volete.');
    expect(eveningsLine(1234)).toBe('1.234, da rileggere quando volete.');
  });
});

describe('cycleView', () => {
  const today = '2026-12-12';
  it('my own cycle, private', () => {
    expect(cycleView({ lastStart: '2026-11-21', length: 28 }, false, null, 'Marco', today)).toEqual(
      {
        date: '19 dic',
        line: 'prossimo inizio, tra 7 giorni',
        status: 'Visibile solo a te',
        action: 'Condividi con Marco',
        partnerLine: null,
      },
    );
  });

  it('my own cycle, shared, and the partner shares theirs too', () => {
    expect(
      cycleView({ lastStart: '2026-11-21', length: 28 }, true, '2026-12-13', 'Sam', today),
    ).toMatchObject({
      status: 'Condiviso con Sam',
      action: 'Non condividere più',
      partnerLine: 'Sam: 13 dic',
    });
  });

  it("only the partner's", () => {
    expect(cycleView(null, false, '2026-12-13', 'Giulia', today)).toEqual({
      date: '13 dic',
      line: 'prossimo inizio di Giulia, domani',
      status: 'Condiviso da Giulia',
      action: 'Aggiungi il tuo',
      partnerLine: null,
    });
  });

  it('nothing yet', () => {
    expect(cycleView(null, false, null, 'Marco', today)).toEqual({
      date: null,
      line: 'Solo per te, se ti serve: le date restano sul telefono.',
      status: null,
      action: 'Aggiungi le date',
      partnerLine: null,
    });
  });
});

describe('celebrationText', () => {
  it('says where the step brings you', () => {
    expect(celebrationText('CASA')).toBe('Tappa completata · Un passo in più verso casa vostra');
    expect(celebrationText('MATRIMONIO')).toBe(
      'Tappa completata · Un passo in più verso il vostro matrimonio',
    );
  });
});
