import { describe, expect, it } from 'vitest';
import type { ArchiveItem, HeartDTO } from '../api/types';
import {
  bulletinLines,
  collectionLine,
  dayButtons,
  eveningView,
  hasPoster,
  hemShown,
  isLatest,
  monthsOf,
  sameHeart,
  weekRange,
  withThisWeek,
} from './collezione';
import { addDays } from './dates';
import type { HeartDay, Meteo } from './filo';

const heart = (week: string): HeartDTO => ({
  week,
  days: Array.from({ length: 7 }, (_, i) => ({
    day: addDays(week, i),
    left: { mood: null, crossed: false },
    right: { mood: null, crossed: false },
  })),
  hem: false,
});

describe("l'orlo, tra gli altri cuori", () => {
  it('waits, this week, until its sentence was read on this phone', () => {
    const h = { ...heart('2026-12-21'), hem: true };
    expect(hemShown(h, '2026-12-27', false)).toBe(false);
    expect(hemShown(h, '2026-12-27', true)).toBe(true);
    // Its week over, the heart keeps what was sewn: nothing is hidden any more.
    expect(hemShown(h, '2026-12-28', false)).toBe(true);
    expect(hemShown({ ...h, hem: false }, '2026-12-28', true)).toBe(false);
  });
});

describe('the week under way, among what was read a while ago', () => {
  const read = [heart('2026-12-21'), heart('2026-12-14')];
  const now = heart('2026-12-21');
  now.days[6]!.left = { mood: 'FELICE', crossed: true };

  it('takes its own place, and leaves the others as they are', () => {
    const list = withThisWeek(read, now);
    expect(list.map((h) => h.week)).toEqual(['2026-12-21', '2026-12-14']);
    expect(list[0]).toBe(now);
    expect(list[1]).toBe(read[1]);
  });

  it('changes nothing while the evening is unknown, or once its week went by', () => {
    expect(withThisWeek(read, null)).toEqual(read);
    expect(withThisWeek(read, heart('2026-12-28'))).toEqual(read);
  });

  it('is newer by a thread, a colour or its hem', () => {
    const was = heart('2026-12-21');
    expect(sameHeart(was, heart('2026-12-21'))).toBe(true);
    expect(sameHeart(now, was)).toBe(false);
    const coloured = heart('2026-12-21');
    coloured.days[6]!.right = { mood: 'SERENO', crossed: false };
    expect(sameHeart(coloured, was)).toBe(false);
    expect(sameHeart({ ...was, hem: true }, was)).toBe(false);
  });
});

describe('una settimana, scritta', () => {
  it.each([
    ['2027-01-11', "Dall'11 al 17 gennaio"],
    ['2027-02-08', "Dall'8 al 14 febbraio"],
    ['2027-02-01', 'Dal 1° al 7 febbraio'],
    ['2027-08-02', "Dal 2 all'8 agosto"],
    ['2027-07-05', "Dal 5 all'11 luglio"],
    ['2026-10-26', 'Dal 26 ottobre al 1° novembre'],
    ['2026-12-28', 'Dal 28 dicembre al 3 gennaio'],
  ])('%s: %s', (week, said) => expect(weekRange(week)).toBe(said));
});

describe('i vostri cuori', () => {
  it('fill a poster as soon as one of them is finished', () => {
    const answered = (h: HeartDTO): HeartDTO => ({
      ...h,
      days: h.days.map((d) => ({
        ...d,
        left: { mood: null, crossed: true },
        right: { mood: null, crossed: true },
      })),
    });
    const now = heart('2026-12-21');
    expect(hasPoster({ today: '2026-12-27', items: [now] })).toBe(false);
    expect(hasPoster({ today: '2026-12-27', items: [answered(now)] })).toBe(true);
    expect(hasPoster({ today: '2026-12-27', items: [now, heart('2026-12-07')] })).toBe(true);
    expect(hasPoster({ today: '2026-12-27', items: [] })).toBe(false);
  });

  it('month by month, in the month where most of the week is', () => {
    const weeks = ['2027-01-04', '2026-12-28', '2026-12-21', '2026-11-30', '2026-11-23'];
    expect(
      monthsOf(weeks.map(heart), '2027-01-06').map((m) => [m.label, m.hearts.map((h) => h.week)]),
    ).toEqual([
      ['Gennaio', ['2027-01-04']],
      ['Dicembre 2026', ['2026-12-28', '2026-12-21', '2026-11-30']],
      ['Novembre 2026', ['2026-11-23']],
    ]);
  });

  it('says since when, or that the first one is on its way', () => {
    const line = (first: string, total: number, today = '2027-01-15') =>
      collectionLine({ first, total, today });
    expect(line('2027-01-12', 1)).toBe('Il primo si tesse questa settimana.');
    expect(line('2027-01-02', 3)).toBe('Uno per settimana, da gennaio.');
    expect(line('2026-10-05', 14)).toBe('Uno per settimana, da ottobre 2026.');
    expect(line('2026-10-05', 12, '2026-12-27')).toBe('Uno per settimana, da ottobre.');
  });
});

describe('una serata, sotto il dito', () => {
  const day = (left: Meteo | null, right: Meteo | null): HeartDay => ({
    day: '2026-12-10',
    left: { mood: left, crossed: true },
    right: { mood: right, crossed: true },
  });
  const item: ArchiveItem = {
    day: '2026-12-10',
    numero: 4,
    tema: 'Ricordi',
    testo: 'Di che cosa hai ancora voglia di ridere?',
  };
  const names = { left: 'Giulia', right: 'Marco' };
  const seen = (d: HeartDay, i?: ArchiveItem, mine: 'left' | 'right' = 'left', today?: string) =>
    eveningView(d, i, { today: today ?? '2026-12-27', names, mine });

  it('brings back both weathers, the question and both answers, in the same order for both', () => {
    const both = { ...item, mine: 'Del traghetto perso.', partner: 'Del mio taglio di capelli.' };
    expect(seen(day('SERENO', 'TEMPESTOSO'), both)).toEqual({
      title: 'Giovedì 10 dicembre',
      weather: 'Giulia: sereno · Marco: tempestoso',
      question: 'Di che cosa hai ancora voglia di ridere?',
      answers: [
        { name: 'Giulia', text: 'Del traghetto perso.' },
        { name: 'Marco', text: 'Del mio taglio di capelli.' },
      ],
      note: null,
      tonight: false,
    });
    expect(seen(day(null, 'FELICE'), both, 'right')).toMatchObject({
      weather: 'Marco: felice',
      answers: [
        { name: 'Giulia', text: 'Del mio taglio di capelli.' },
        { name: 'Marco', text: 'Del traghetto perso.' },
      ],
    });
  });

  it('is gentle with what is missing', () => {
    expect(seen(day(null, null), { ...item, mine: 'La mia.' })).toMatchObject({
      weather: null,
      answers: [{ name: 'Giulia', text: 'La mia.' }],
      note: "Quella sera c'è solo la tua risposta.",
    });
    expect(seen(day('STANCO', null), item)).toMatchObject({
      answers: [],
      note: 'Questa domanda è rimasta in sospeso. Potete sempre parlarne a voce, stasera.',
    });
    expect(seen(day('STANCO', null))).toMatchObject({
      question: null,
      note: "Quella sera non c'era una domanda.",
    });
  });

  it('GOLDEN RULE: tonight is read in Domanda, whatever is known here', () => {
    const both = { ...item, mine: 'La mia.', partner: 'SEGRETO' };
    const tonight = seen(day('SERENO', 'FELICE'), both, 'left', '2026-12-10');
    expect(tonight).toMatchObject({ tonight: true, question: null, answers: [] });
    expect(tonight.note).toBe('La serata di oggi si legge in Domanda.');
    expect(JSON.stringify(tonight)).not.toContain('SEGRETO');
  });
});

describe('i sette giorni sotto il cuore', () => {
  const names = { left: 'Giulia', right: 'Marco' };
  const e = (mood: Meteo | null, crossed: boolean) => ({ mood, crossed });
  const week: HeartDay[] = [
    ['2026-12-21', e(null, false), e(null, false)],
    ['2026-12-22', e('SERENO', true), e(null, false)],
    ['2026-12-23', e(null, true), e('TEMPESTOSO', true)],
    ['2026-12-24', e('FELICE', false), e(null, false)],
    ['2026-12-25', e(null, false), e(null, false)],
    ['2026-12-26', e(null, false), e(null, false)],
    ['2026-12-27', e(null, false), e(null, false)],
  ].map(([day, left, right]) => ({ day, left, right }) as HeartDay);
  const buttons = dayButtons(week, '2026-12-24', '2026-12-22', names);

  it('shows the two colours of each evening, as in the heart', () => {
    expect(buttons.map((b) => b.letter).join('')).toBe('LMMGVSD');
    expect(buttons.map((b) => b.dots)).toEqual([
      [null, null],
      ['#ddb765', '#efe2d1'],
      ['#c8b197', '#6e2434'],
      ['#c4663b', null],
      [null, null],
      [null, null],
      [null, null],
    ]);
  });

  it('opens from the first evening of the two of them until tonight', () => {
    expect(buttons.map((b) => b.open)).toEqual([false, true, true, true, false, false, false]);
  });

  it('says the evening, and nothing about one still to come', () => {
    expect(buttons[1]!.said).toBe(
      'Martedì 22 dicembre: Giulia, meteo sereno; Marco, nessuna risposta',
    );
    expect(buttons[4]!.said).toBe('Venerdì 25 dicembre');
  });
});

describe('il bollettino', () => {
  const b = { text: 'Sole.', forecast: 'sereno, con abbracci sparsi', gesture: 'il caffè pronto' };

  it('is for tomorrow on its Sunday, then for the days that follow', () => {
    expect(bulletinLines(b, '2026-12-21', '2026-12-27')).toEqual([
      'Previsioni: sereno, con abbracci sparsi.',
      'Un gesto per domani: il caffè pronto.',
    ]);
    expect(bulletinLines(b, '2026-12-21', '2026-12-30')[1]).toBe(
      'Un gesto per questi giorni: il caffè pronto.',
    );
  });

  it('keeps only its story once its week is far', () => {
    const old = { ...b, forecast: null, gesture: null };
    expect(bulletinLines(old, '2026-12-21', '2027-02-01')).toEqual([]);
  });
});

describe('da tenere', () => {
  it('is the last finished heart: until the next one is', () => {
    expect(isLatest('2026-12-21', '2026-12-27')).toBe(true);
    expect(isLatest('2026-12-21', '2027-01-03')).toBe(true);
    expect(isLatest('2026-12-21', '2027-01-04')).toBe(false);
  });
});
