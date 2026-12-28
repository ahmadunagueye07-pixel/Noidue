import { describe, expect, it } from 'vitest';
import type { Mood, TodayDTO } from '../api/types';
import { LINEN, PALE, THREAD } from './filo';
import { evening } from './fixtures';
import {
  crossingsBetween,
  greetingSize,
  heartDays,
  heartSaid,
  heldBack,
  homeHeartWidth,
  homeSpacing,
  isWoven,
  questionSize,
  readyHeart,
  shownKeys,
  thisWeek,
  todayWeave,
  withoutEvening,
  writingSize,
} from './settimana';

const FRIDAY = '2026-12-25';

/** Giulia opened the space; seen from her phone, then from Marco's. */
function giulia(p: Partial<TodayDTO> = {}): TodayDTO {
  return evening({
    day: FRIDAY,
    moods: ['SERENO/FELICE', 'FELICE/', 'STANCO/SERENO', '/PIOVOSO', '/SERENO', '', ''],
    answers: ['both', 'mine', 'both', 'both', 'partner', '', ''],
    ...p,
  });
}
function marco(): TodayDTO {
  return evening({
    day: FRIDAY,
    moods: ['FELICE/SERENO', '/FELICE', 'SERENO/STANCO', 'PIOVOSO/', 'SERENO/', '', ''],
    answers: ['both', 'partner', 'both', 'both', 'mine', '', ''],
  });
}
const states = (t: TodayDTO, role: 'CREATOR' | 'JOINER' = 'CREATOR', queued = false) => {
  const w = todayWeave(t, role, queued);
  return { left: w.left.map((x) => x.state), right: w.right.map((x) => x.state) };
};

describe('the heart of the week, from Oggi', () => {
  it('is the same heart on both phones', () => {
    expect(todayWeave(marco(), 'JOINER', false)).toEqual(todayWeave(giulia(), 'CREATOR', false));
  });

  it('shows who crossed, who missed, and what is still to come', () => {
    expect(states(giulia())).toEqual({
      left: ['passed', 'passed', 'passed', 'passed', 'next', 'next', 'next'],
      right: ['passed', 'missed', 'passed', 'passed', 'passed', 'next', 'next'],
    });
    // Thursday, answered without choosing a weather.
    expect(todayWeave(giulia(), 'CREATOR', false).left[3]!.color).toBe(LINEN);
  });

  it('takes the weather chosen a moment ago, before the week says so', () => {
    const t = giulia();
    const chosen = { ...t, mood: { ...t.mood!, mine: 'TEMPESTOSO' as Mood } };
    const w = todayWeave(chosen, 'CREATOR', false);
    expect(w.left[4]).toEqual({ state: 'waiting', color: THREAD.TEMPESTOSO });
  });

  it('lets my thread cross as soon as my answer is on the phone, network or not', () => {
    expect(states(giulia(), 'CREATOR', true).left[4]).toBe('passed');
    const sealed = giulia({ mine: { text: 'La torta.', sealedAt: '2026-12-25T19:40:00Z' } });
    expect(states(sealed).left[4]).toBe('passed');
  });

  it('lets my partner’s thread cross as soon as the evening says so', () => {
    const t = giulia({ partner: { firstName: 'Marco', hasAnswered: true } });
    const late = { ...t, week: t.week.map((w) => ({ ...w, partner: false, both: false })) };
    expect(states(late).right[4]).toBe('passed');
  });

  it('has nothing missed before the two of them began', () => {
    const t = { ...giulia(), couple: { daysTogether: 2, evenings: 0 } };
    const none = { ...t, week: t.week.map((w) => ({ ...w, both: false, mine: false })) };
    expect(states(none).left.slice(0, 5)).toEqual(['before', 'before', 'before', 'missed', 'next']);
  });

  it('has its hem once the sentence of the week is whole, and read on this phone', () => {
    const half = { week: '2026-12-21', first: true, starter: 'In cucina noi due' };
    const t = (mine: string | null, whole: { text: string; day: string } | null) =>
      giulia({ sentence: { ...half, mine, partnerSealed: !!whole, whole } });
    const hem = (e: TodayDTO, read = true) => todayWeave(e, 'CREATOR', false, read).hem;
    const whole = t('cantiamo', { text: 'In cucina…', day: FRIDAY });
    expect([giulia(), t(null, null), t('cantiamo', null)].map((e) => hem(e))).toEqual([
      false,
      false,
      false,
    ]);
    expect(hem(whole)).toBe(true);
    // Until then it is not given away by the heart: the sentence itself brings it.
    expect(hem(whole, false)).toBe(false);
  });

  it('is told as the hearts of the collection are', () => {
    const half = { week: '2026-12-21', first: true, starter: 'In cucina noi due' };
    const whole = { text: 'In cucina noi due cantiamo.', day: FRIDAY };
    const t = giulia({ sentence: { ...half, mine: 'cantiamo', partnerSealed: true, whole } });
    expect(thisWeek(t, 'CREATOR', true)).toEqual({
      week: '2026-12-21',
      days: heartDays(t, 'CREATOR', true),
      hem: true,
    });
    expect(thisWeek(marco(), 'JOINER', false)).toEqual(thisWeek(giulia(), 'CREATOR', false));
    expect(thisWeek(giulia(), 'CREATOR', false).hem).toBe(false);
  });

  it('survives a day without its weather block', () => {
    const w = todayWeave({ ...giulia(), mood: null }, 'CREATOR', false);
    expect(w.left[0]).toEqual({ state: 'passed', color: LINEN });
  });
});

describe('each thread crosses once in front of the person', () => {
  const weave = todayWeave(giulia(), 'CREATOR', false);

  it('names the threads that have crossed', () => {
    expect(shownKeys(weave)).toEqual([
      'left0',
      'left1',
      'left2',
      'left3',
      'right0',
      'right2',
      'right3',
      'right4',
    ]);
  });

  it('holds back those this phone has not shown yet, and only those', () => {
    const seen = new Set(shownKeys(weave).filter((k) => k !== 'right4' && k !== 'left3'));
    const w = heldBack(weave, seen);
    // Marco's waits at the edge, in its colour; a plain one had nothing to show.
    expect(w.right[4]).toEqual({ state: 'waiting', color: THREAD.SERENO });
    expect(w.left[3]).toEqual({ state: 'next', color: null });
    expect(w.right[1]).toEqual(weave.right[1]);
    expect(w.left.slice(0, 3)).toEqual(weave.left.slice(0, 3));
  });

  it('is the very same heart when everything was seen', () => {
    expect(heldBack(weave, new Set(shownKeys(weave)))).toBe(weave);
  });

  it('sews its hem once too, whatever the threads do', () => {
    const hemmed = { ...weave, hem: true };
    expect(shownKeys(hemmed)).toEqual([...shownKeys(weave), 'hem']);
    expect(heldBack(hemmed, new Set(shownKeys(weave)))).toEqual(weave);
    expect(heldBack(hemmed, new Set(shownKeys(hemmed)))).toBe(hemmed);
    // A thread still to show does not undo it.
    const late = heldBack(hemmed, new Set(shownKeys(hemmed).filter((k) => k !== 'right4')));
    expect([late.hem, late.right[4]!.state]).toEqual([true, 'waiting']);
    // And it stays when tonight's threads cross again.
    expect(withoutEvening(['right4', 'hem'], FRIDAY)).toEqual(['hem']);
  });
});

describe('what moves between two hearts', () => {
  const weave = todayWeave(giulia(), 'CREATOR', false);
  const seen = (...missing: string[]) =>
    new Set(shownKeys(weave).filter((k) => !missing.includes(k)));

  it('is nothing when nothing changed, even in a new object', () => {
    expect(crossingsBetween(weave, todayWeave(giulia(), 'CREATOR', false))).toEqual([]);
  });

  it('is the thread that waited at the edge, or outside the heart', () => {
    expect(crossingsBetween(heldBack(weave, seen('right4', 'left3')), weave)).toEqual([
      { side: 'left', index: 3, color: LINEN, from: 108, to: 0 },
      { side: 'right', index: 4, color: THREAD.SERENO, from: 78, to: 0 },
    ]);
  });

  it('is also a thread that comes to the edge, when the weather is chosen', () => {
    const t = giulia();
    const chosen = { ...t, mood: { ...t.mood!, mine: 'FELICE' as Mood } };
    expect(crossingsBetween(weave, todayWeave(chosen, 'CREATOR', false))).toEqual([
      { side: 'left', index: 4, color: THREAD.FELICE, from: 108, to: 78 },
    ]);
  });

  it('is never a thread that goes back: on Monday the heart is empty at once', () => {
    const monday = todayWeave(evening({ day: '2026-12-28' }), 'CREATOR', false);
    expect(crossingsBetween(weave, monday)).toEqual([]);
  });

  it('is never an evening that was missed: its pale thread is simply there', () => {
    const t = giulia();
    const chosen = { ...t, mood: { ...t.mood!, mine: 'FELICE' as Mood } };
    const waiting = todayWeave(chosen, 'CREATOR', false);
    const gone: typeof waiting = {
      ...waiting,
      left: waiting.left.map((x, i) => (i === 4 ? { state: 'missed', color: PALE } : x)),
    };
    expect(crossingsBetween(waiting, gone)).toEqual([]);
  });

  it('goes evening by evening, so that a whole week weaves itself in order', () => {
    const all = crossingsBetween(heldBack(weave, new Set()), weave);
    expect(all.map((c) => c.index)).toEqual([0, 0, 1, 2, 2, 3, 3, 4]);
  });
});

describe('the heart, read aloud', () => {
  const names = { left: 'Giulia', right: 'Marco' };

  it('says each evening until today, and never what was answered', () => {
    const t = giulia();
    const said = heartSaid(heartDays(t, 'CREATOR', false), t.day, '2026-12-01', names);
    expect(said).toBe(
      [
        'Lunedì: Giulia, meteo sereno; Marco, meteo felice.',
        'Martedì: Giulia, meteo felice; Marco, nessuna risposta.',
        'Mercoledì: Giulia, meteo stanco; Marco, meteo sereno.',
        'Giovedì: Giulia, risposta data; Marco, meteo piovoso.',
        'Oggi: Giulia, risposta da scrivere; Marco, meteo sereno.',
      ].join(' '),
    );
  });

  it('says that the hem is sewn', () => {
    const t = giulia();
    const said = heartSaid(heartDays(t, 'CREATOR', false), t.day, '2026-12-01', names, true);
    expect(said.endsWith(" L'orlo è cucito: la vostra frase è intera.")).toBe(true);
  });

  it('starts with the couple, not with the Monday', () => {
    const t = giulia();
    const said = heartSaid(heartDays(t, 'CREATOR', false), t.day, '2026-12-24', names);
    expect(said.startsWith('Giovedì')).toBe(true);
  });
});

describe("la taille du cœur sur l'accueil", () => {
  it('leaves room for the question and its button on the first screen', () => {
    expect(homeHeartWidth(390, 763)).toBe(161);
    expect(homeHeartWidth(360, 704)).toBe(124);
    expect(homeHeartWidth(360, 640)).toBe(84);
  });

  it('is never too small to be read, nor wider than its card allows', () => {
    expect(homeHeartWidth(320, 480)).toBe(84);
    expect(homeHeartWidth(412, 880)).toBe(181);
    expect(homeHeartWidth(820, 1180)).toBe(210);
  });
});

describe("l'aria intorno alla sera, sull'accueil", () => {
  it('leaves less of it on a small phone: the button stays on the first screen', () => {
    expect(homeSpacing(390, 763)).toEqual({ top: 16, gap: 18, tight: false });
    expect(homeSpacing(360, 740)).toEqual({ top: 8, gap: 14, tight: false });
    expect(homeSpacing(360, 640)).toEqual({ top: 8, gap: 11, tight: true });
    // A larger text setting makes a tall phone narrow.
    expect(homeSpacing(320, 711)).toEqual({ top: 8, gap: 11, tight: true });
  });

  it('greets on one line: the size follows the name and the room it has', () => {
    const size = (text: string, room: number) => greetingSize(text, room).fontSize;
    expect(size('Buonasera, Giulia', 260)).toBe(32);
    expect(size('Buonasera, Annamaria', 260)).toBe(27);
    expect(size('Buongiorno, Pierfrancesco', 260)).toBe(23);
    // The narrowest phone.
    expect(size('Buonasera, Giulia', 220)).toBe(27);
    // Two names that hold nowhere: the smallest, on two lines.
    expect(size('Buonasera, Maria Vittoria Immacolata', 220)).toBe(23);
  });

  it('writes a long question smaller, and one size less on a small phone', () => {
    const size = (letters: number, tight: boolean) =>
      questionSize('a'.repeat(letters), tight).fontSize;
    expect([58, 59, 84, 85].map((n) => size(n, false))).toEqual([30, 27, 27, 24]);
    expect([58, 59, 84, 85].map((n) => size(n, true))).toEqual([27, 24, 24, 22]);
  });
});

describe('mentre si scrive', () => {
  it('sets the question smaller, whatever the phone: the keyboard has taken half of it', () => {
    const size = (letters: number) => writingSize('a'.repeat(letters)).fontSize;
    expect([20, 84, 85, 120].map(size)).toEqual([24, 24, 22, 22]);
  });
});

describe('la sera che si apre', () => {
  it("forgets tonight's two threads, so that they cross again, together", () => {
    const shown = ['left0', 'right0', 'left4', 'right4'];
    expect(withoutEvening(shown, '2026-12-25')).toEqual(['left0', 'right0']);
    expect(withoutEvening(shown, '2026-12-27')).toEqual(shown);
  });
});

describe('il cuore finito', () => {
  it("is woven once Sunday's two threads are through", () => {
    const sunday = evening({
      day: '2026-12-27',
      moods: ['', '', '', '', '', '', 'SERENO/FELICE'],
      answers: ['', '', '', '', '', '', 'both'],
    });
    expect(isWoven(todayWeave(sunday, 'CREATOR', false))).toBe(true);
    const alone = { ...sunday, week: sunday.week.map((w) => ({ ...w, partner: false })) };
    alone.partner = { ...sunday.partner, hasAnswered: false };
    expect(isWoven(todayWeave(alone, 'CREATOR', false))).toBe(false);
  });
});

describe('il cuore da scoprire', () => {
  const sunday = (answers: 'both' | 'mine' | '', p: Partial<TodayDTO> = {}) =>
    evening({
      day: '2026-12-27',
      answers: ['both', '', '', '', '', '', answers],
      lastHeart: '2026-12-14',
      ...p,
    });
  const on = (day: string, lastHeart: string | null) => evening({ day, lastHeart });

  it("is this week's on Sunday, once its answers are open here", () => {
    expect(readyHeart(sunday('both'), true)).toBe('2026-12-21');
    expect(readyHeart(sunday('both'), false)).toBeNull();
    expect(readyHeart(sunday('mine'), false)).toBeNull();
  });

  it("is last week's at the start of the next one", () => {
    expect(readyHeart(on('2026-12-28', '2026-12-21'), false)).toBe('2026-12-21');
    expect(readyHeart(on('2026-12-30', '2026-12-21'), true)).toBe('2026-12-21');
  });

  it('is not said again all week long, nor when there is none', () => {
    expect(readyHeart(on('2026-12-31', '2026-12-21'), false)).toBeNull();
    expect(readyHeart(on('2026-12-28', null), false)).toBeNull();
  });
});
