import { describe, expect, it } from 'vitest';
import {
  cut,
  EDGE_OFFSET,
  edgeWay,
  heartFinished,
  LINEN,
  LOOM,
  OVER,
  PALE,
  shades,
  strands,
  THREAD,
  THREAD_LENGTH,
  threadAt,
  threadOf,
  way,
  weaveOf,
  type HeartDay,
  type Meteo,
} from './filo';

const TODAY = '2026-12-25'; // a Friday
const FIRST = '2026-12-01';
const WEEK = ['21', '22', '23', '24', '25', '26', '27'].map((d) => `2026-12-${d}`);

/** `F`, `S`… = weather and answer; `f`, `s`… = weather only; `+` = answer only; `.` = nothing. */
const MET: Record<string, Meteo> = {
  s: 'SERENO',
  f: 'FELICE',
  t: 'STANCO',
  p: 'PIOVOSO',
  x: 'TEMPESTOSO',
};
const days = (left: string, right: string): HeartDay[] =>
  WEEK.map((day, i) => {
    const of = (s: string) => {
      const c = s[i] ?? '.';
      return { mood: MET[c.toLowerCase()] ?? null, crossed: c === '+' || c !== c.toLowerCase() };
    };
    return { day, left: of(left), right: of(right) };
  });

describe('the hem', () => {
  it('is there once the sentence of the week is whole, whatever the threads say', () => {
    expect(weaveOf(days('', ''), TODAY, FIRST).hem).toBe(false);
    expect(weaveOf(days('', ''), TODAY, FIRST, true).hem).toBe(true);
    expect(weaveOf(days('SF.TS..', 'FFXPs..'), TODAY, FIRST, true).hem).toBe(true);
  });
});

describe('the thread of an evening', () => {
  it('takes the colour of the weather once the question is answered', () => {
    const of = (mood: Meteo) => threadOf({ day: WEEK[0]!, mood, crossed: true }, TODAY, FIRST);
    expect(of('SERENO')).toEqual({ state: 'passed', color: '#ddb765' });
    expect(of('FELICE')).toEqual({ state: 'passed', color: '#c4663b' });
    expect(of('STANCO')).toEqual({ state: 'passed', color: '#e6b9b3' });
    expect(of('PIOVOSO')).toEqual({ state: 'passed', color: '#7e8f6e' });
    expect(of('TEMPESTOSO')).toEqual({ state: 'passed', color: '#6e2434' });
  });

  it('is of plain linen when no weather was chosen', () => {
    expect(threadOf({ day: TODAY, mood: null, crossed: true }, TODAY, FIRST)).toEqual({
      state: 'passed',
      color: LINEN,
    });
  });

  it('is pale when an evening went by without an answer, whatever its weather', () => {
    const pale = { state: 'missed', color: PALE };
    expect(threadOf({ day: WEEK[3]!, mood: null, crossed: false }, TODAY, FIRST)).toEqual(pale);
    expect(threadOf({ day: WEEK[3]!, mood: 'FELICE', crossed: false }, TODAY, FIRST)).toEqual(pale);
  });

  it('waits at the edge tonight, once the weather is chosen', () => {
    expect(threadOf({ day: TODAY, mood: 'STANCO', crossed: false }, TODAY, FIRST)).toEqual({
      state: 'waiting',
      color: THREAD.STANCO,
    });
    expect(threadOf({ day: TODAY, mood: null, crossed: false }, TODAY, FIRST)).toEqual({
      state: 'next',
      color: null,
    });
  });

  it('is still to come after today', () => {
    expect(threadOf({ day: WEEK[5]!, mood: null, crossed: false }, TODAY, FIRST).state).toBe(
      'next',
    );
  });

  it('is never missed before the two of them had begun', () => {
    const began = '2026-12-24';
    expect(threadOf({ day: WEEK[2]!, mood: null, crossed: false }, TODAY, began)).toEqual({
      state: 'before',
      color: null,
    });
    expect(threadOf({ day: WEEK[3]!, mood: null, crossed: false }, TODAY, began).state).toBe(
      'missed',
    );
  });
});

describe('the week', () => {
  it('has seven threads on each side, Monday first', () => {
    const w = weaveOf(days('SF.TS..', 'FFXPs..'), TODAY, FIRST);
    expect(w.left.map((t) => t.state)).toEqual([
      'passed',
      'passed',
      'missed',
      'passed',
      'passed',
      'next',
      'next',
    ]);
    expect(w.right.map((t) => t.state)).toEqual([
      'passed',
      'passed',
      'passed',
      'passed',
      'waiting',
      'next',
      'next',
    ]);
    expect(w.right[2]!.color).toBe(THREAD.TEMPESTOSO);
  });

  it('is finished once it is over, or once both have answered on Sunday', () => {
    const full = days('SSSSSSS', 'FFFFFFF');
    const half = days('SSSSSSS', 'FFFFFFf');
    expect(heartFinished(full, '2026-12-27')).toBe(true);
    expect(heartFinished(half, '2026-12-27')).toBe(false);
    expect(heartFinished(half, '2026-12-28')).toBe(true);
    expect(heartFinished(days('S......', '.......'), '2026-12-22')).toBe(false);
  });
});

describe('the drawing', () => {
  it('sends the left threads one way and the right ones the other', () => {
    expect(way('left', 0)).toBe('M-36 5H71');
    expect(way('left', 6)).toBe('M-36 65H71');
    expect(way('right', 0)).toBe('M5 -36V71');
    expect(way('right', 3, -5)).toBe('M30 -36V71');
    // One that waits is cut where the dash would hide it.
    expect(edgeWay('left', 2)).toBe('M-36 25H-6');
    expect(edgeWay('right', 2)).toBe('M25 -36V-6');
    // The dashes that hide a thread, then let it wait at the edge, are longer than it.
    expect(THREAD_LENGTH).toBeGreaterThan(71 + 36);
    expect(EDGE_OFFSET).toBeLessThan(THREAD_LENGTH);
  });

  it('passes over then under, one square out of two', () => {
    const squares = OVER.split('M').filter(Boolean);
    expect(squares).toHaveLength(24);
    expect(squares[0]).toBe('10 0h10v10h-10z');
    expect(OVER).not.toContain('M0 0h10');
    expect(LOOM.split('M').filter(Boolean)).toHaveLength(14);
  });

  it('gathers the threads of one side by colour, those that are through', () => {
    const w = weaveOf(days('SF.SS..', '....f..'), TODAY, FIRST);
    expect(strands(w, 'left')).toEqual([
      { color: THREAD.SERENO, d: way('left', 0) + way('left', 3) + way('left', 4) },
      { color: THREAD.FELICE, d: way('left', 1) },
      { color: PALE, d: way('left', 2) },
    ]);
    // Friday's thread waits at the edge on the right: it is not through.
    expect(strands(w, 'right')).toEqual([
      { color: PALE, d: [0, 1, 2, 3].map((i) => way('right', i)).join('') },
    ]);
    expect(strands(w, 'left', (i) => i > 2)).toEqual([
      { color: THREAD.SERENO, d: way('left', 3) + way('left', 4) },
    ]);
  });

  it('shades only the squares where two threads really cross', () => {
    const w = weaveOf(days('SF.....', '.S.....'), '2026-12-22', '2026-12-22');
    // Monday was before the beginning for the right side: only Tuesday crosses,
    // with both threads of the left. Over the right thread, the shade runs along it.
    expect(shades(w)).toEqual([
      { along: 'y', d: 'M10 0h10v10h-10z' },
      { along: 'x', d: 'M10 10h10v10h-10z' },
    ]);
    expect(shades(w, (row) => row === 1)).toEqual([{ along: 'x', d: 'M10 10h10v10h-10z' }]);
  });

  it('puts together the squares that share one shade, so that few shapes are drawn', () => {
    const full = weaveOf(days('SSSSSSS', 'FFFFFFF'), '2026-12-28', FIRST);
    const drawn = shades(full);
    expect(drawn).toHaveLength(14);
    expect(drawn.map((s) => s.d.split('M').length - 1).reduce((a, b) => a + b)).toBe(49);
    // Along x, a column: its squares have the same left and right sides.
    const column = drawn.find((s) => s.along === 'x')!;
    expect(new Set(column.d.match(/M(\d+)/g))).toHaveProperty('size', 1);
  });

  it('gives each thread a darker edge of the same colour', () => {
    expect(cut('#ffffff')).toBe('#c4bbbd');
    expect(cut('#c4663b')).toBe('#994d30');
  });
});

describe('a finger on the heart', () => {
  const w = weaveOf(days('SF.TS..', 'FFXPs..'), TODAY, FIRST);
  /** From the straight square of the threads to what is on screen, a quarter turn less half. */
  const on = (x: number, y: number) => [(x - y) / Math.SQRT2, (x + y) / Math.SQRT2] as const;

  it('finds the thread that shows on top', () => {
    expect(threadAt(...on(5, 5), w)).toEqual({ side: 'left', index: 0 });
    expect(threadAt(...on(15, 5), w)).toEqual({ side: 'right', index: 1 });
    expect(threadAt(...on(25, 35), w)).toEqual({ side: 'right', index: 2 });
  });

  it('finds the thread underneath when the one above has not passed yet', () => {
    // Friday: the right thread only waits, the left one is through.
    expect(threadAt(...on(45, 35), w)).toEqual({ side: 'left', index: 3 });
    expect(threadAt(...on(45, 45), w)).toEqual({ side: 'left', index: 4 });
    expect(threadAt(...on(65, 65), w)).toBeNull();
  });

  it('finds a thread by its lobe, where it is alone', () => {
    expect(threadAt(...on(-20, 35), w)).toEqual({ side: 'left', index: 3 });
    expect(threadAt(...on(35, -20), w)).toEqual({ side: 'right', index: 3 });
    // A thread that waits at the edge can be touched there, in its lobe.
    expect(threadAt(...on(45, -20), w)).toEqual({ side: 'right', index: 4 });
    expect(threadAt(...on(55, -20), w)).toBeNull();
  });

  it('finds nothing outside the heart', () => {
    expect(threadAt(...on(-34, 2), w)).toBeNull();
    expect(threadAt(...on(-5, -5), w)).toBeNull();
    expect(threadAt(...on(75, 40), w)).toBeNull();
  });
});
