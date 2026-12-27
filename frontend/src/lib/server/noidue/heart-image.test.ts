import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPng, type Picture } from '@/test-utils/png';
import { addDays } from './day';
import { PALE, THREAD, weaveOf, type Meteo, type Weave } from './filo';
import { drawPoster, drawWeek, posterWords, WRITABLE, weekWords } from './heart-image';

const WEEK = '2026-12-21';
const CREAM = '#fdf7ee';
const GOLD = '#dfc495';
/** The place of a heart still to come. */
const TO_COME = '#f3e5d5';
const METEO: Meteo[] = ['SERENO', 'FELICE', 'STANCO', 'PIOVOSO', 'TEMPESTOSO'];

/** A past week: every evening answered, except the ones that `missed` names. */
function week(
  left: (i: number) => Meteo,
  right: (i: number) => Meteo,
  missed: (i: number) => boolean = () => false,
): Weave {
  const days = Array.from({ length: 7 }, (_, i) => ({
    day: addDays(WEEK, i),
    left: { mood: left(i), crossed: !missed(i) },
    right: { mood: right(i), crossed: true },
  }));
  return weaveOf(days, addDays(WEEK, 7), '2026-01-01');
}
const plain = (left: Meteo, right: Meteo) =>
  week(
    () => left,
    () => right,
  );
/** Every colour next to every other: the heaviest image there can be. */
const motley = (seed: number) =>
  week(
    (i) => METEO[(seed * 3 + i * 2) % 5]!,
    (i) => METEO[(seed + i * 3 + 1) % 5]!,
  );
const mondays = (from: string, n: number) =>
  Array.from({ length: n }, (_, i) => addDays(from, i * 7));

/** Columns and rows where something else than the paper is drawn, inside the frame. */
function drawn(p: Picture, frame: number): { left: number; right: number; bottom: number } {
  const box = { left: p.width, right: 0, bottom: 0 };
  for (let y = frame + 6; y < p.height - frame - 6; y += 2)
    for (let x = frame + 6; x < p.width - frame - 6; x += 2)
      if (p.at(x, y) !== CREAM) {
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x);
        box.bottom = Math.max(box.bottom, y);
      }
  return box;
}

afterEach(() => vi.restoreAllMocks());

describe('weekWords', () => {
  const line = (monday: string) => weekWords(['Giulia', 'Marco'], monday).line;
  const title = (left: string | null, right: string | null) => weekWords([left, right], WEEK).title;

  it('names the couple and says when it was', () => {
    expect(weekWords(['Giulia', 'Marco'], WEEK)).toEqual({
      title: ['Giulia e Marco'],
      line: 'Dal 21 al 27 dicembre 2026',
    });
  });

  it('says the days as Italian says them, the year included', () => {
    expect(line('2026-10-26')).toBe('Dal 26 ottobre al 1° novembre 2026');
    expect(line('2026-12-28')).toBe('Dal 28 dicembre 2026 al 3 gennaio 2027');
    expect(line('2027-01-11')).toBe("Dall'11 al 17 gennaio 2027");
    expect(line('2026-06-01')).toBe('Dal 1° al 7 giugno 2026');
    expect(line('2026-11-02')).toBe("Dal 2 all'8 novembre 2026");
  });

  it('writes « ed » before a name in E', () => {
    expect(title('Marco', 'Elena')).toEqual(['Marco ed Elena']);
    expect(title('Emma', 'Èlia')).toEqual(['Emma ed Èlia']);
  });

  it('has a title without the names too', () => {
    expect(title('Giulia', null)).toEqual(['La nostra settimana']);
    expect(title('', '  ')).toEqual(['La nostra settimana']);
  });

  it('keeps what our letters can write of a name', () => {
    expect(title('Giulia 💛', ' Marco\n')).toEqual(['Giulia e Marco']);
    expect(title('Łucja', 'Zoë')).toEqual(['Łucja e Zoë']);
    expect(title('Мария', 'Ngọc')).toEqual(['Мария e Ngọc']);
    expect(title('李娜', 'Marco')).toEqual(['La nostra settimana']);
  });

  it('gives a line to each of two long names, never the half of one', () => {
    expect(title('Maria Vittoria', 'Pierfrancesco')).toEqual(['Maria Vittoria e Pierfrancesco']);
    expect(title('Maria Antonietta', 'Giovanni Battista')).toEqual([
      'Maria Antonietta',
      'e Giovanni Battista',
    ]);
    expect(title('Giovanni Battista', 'Eleonora Vittoria')).toEqual([
      'Giovanni Battista',
      'ed Eleonora Vittoria',
    ]);
  });
});

describe('posterWords', () => {
  it('is the poster of a year, from its first month to its last', () => {
    expect(posterWords(['Giulia', 'Marco'], mondays('2026-01-05', 52))).toEqual({
      title: ['Giulia e Marco,', 'un anno a doppio filo'],
      line: 'gennaio 2026 – dicembre 2026',
    });
  });

  it('does not say a year before there is one', () => {
    expect(posterWords(['Giulia', 'Marco'], mondays('2026-10-05', 12))).toEqual({
      title: ['Giulia e Marco,', 'a doppio filo'],
      line: 'ottobre 2026 – dicembre 2026',
    });
    expect(posterWords(['Giulia', 'Marco'], [WEEK]).line).toBe('dicembre 2026');
  });

  it('puts a week in the month where most of it is', () => {
    expect(posterWords(['Giulia', 'Marco'], ['2026-11-30']).line).toBe('dicembre 2026');
  });

  it('gives a line to each of two long names', () => {
    expect(posterWords(['Maria Antonietta', 'Giovanni Battista'], [WEEK]).title).toEqual([
      'Maria Antonietta',
      'e Giovanni Battista,',
      'a doppio filo',
    ]);
  });

  it('has a title without the names too', () => {
    expect(posterWords([null, 'Marco'], mondays('2026-01-05', 52)).title).toEqual([
      'Un anno a doppio filo',
    ]);
    expect(posterWords([null, 'Marco'], [WEEK]).title).toEqual(['A doppio filo']);
  });
});

describe('our letters', () => {
  it('are all in the font of the names', () => {
    const has = letters(readFileSync('assets/fonts/CormorantGaramond_600SemiBold_Italic.ttf'));
    const allowed = Array.from({ length: 0x10000 }, (_, c) => c).filter((c) =>
      WRITABLE.test(String.fromCharCode(c)),
    );
    expect(allowed.length).toBeGreaterThan(500);
    expect(allowed.filter((c) => !has.has(c)).map((c) => c.toString(16))).toEqual([]);
  });

  it('are all in the font of the dates', () => {
    const has = letters(readFileSync('assets/fonts/Nunito_600SemiBold.ttf'));
    const dates = mondays('2026-01-05', 60).flatMap((w) => [
      weekWords([null, null], w).line,
      posterWords([null, null], ['2026-01-05', w]).line,
    ]);
    const missing = [...new Set(dates.join(''))].filter((c) => !has.has(c.charCodeAt(0)));
    expect(missing).toEqual([]);
  });
});

describe('drawWeek', () => {
  it('is a picture ready to share, with the colours of the week', async () => {
    const png = await drawWeek({
      names: ['Giulia', 'Marco'],
      week: WEEK,
      weave: plain('SERENO', 'PIOVOSO'),
    });
    expect(png.byteLength).toBeLessThan(1_000_000);
    const p = readPng(png);
    expect([p.width, p.height]).toEqual([1080, 1350]);
    expect(p.count(THREAD.SERENO)).toBeGreaterThan(20_000);
    expect(p.count(THREAD.PIOVOSO)).toBeGreaterThan(20_000);
    expect(p.count(THREAD.FELICE)).toBe(0);
    expect(p.count(PALE)).toBe(0);
    expect(p.at(4, 4)).toBe(CREAM);
  });

  it('keeps each partner on their own side', async () => {
    const p = readPng(
      await drawWeek({ names: [null, null], week: WEEK, weave: plain('SERENO', 'PIOVOSO') }),
    );
    const firstColumn = (color: string) => {
      for (let x = 0; x < p.width; x++)
        for (let y = 0; y < p.height; y++) if (p.at(x, y) === color) return x;
      return Infinity;
    };
    expect(firstColumn(THREAD.SERENO)).toBeLessThan(firstColumn(THREAD.PIOVOSO) - 100);
  });

  it('leaves a pale thread for an evening that went by', async () => {
    const weave = week(
      () => 'SERENO',
      () => 'FELICE',
      (i) => i === 2,
    );
    const p = readPng(await drawWeek({ names: ['Giulia', 'Marco'], week: WEEK, weave }));
    expect(p.count(PALE)).toBeGreaterThan(5_000);
  });

  it('holds the longest names inside its frame', async () => {
    const weave = plain('SERENO', 'PIOVOSO');
    const box = async (left: string, right: string) => {
      const p = readPng(await drawWeek({ names: [left, right], week: WEEK, weave }));
      const frame = Array.from({ length: 200 }, (_, x) => x).find((x) => p.at(x, 700) === GOLD)!;
      expect(frame).toBeGreaterThan(20);
      return { frame, ...drawn(p, frame) };
    };
    const short = await box('Giulia', 'Marco');
    for (const [left, right] of [
      ['Maria Antonietta Valentina', 'Giovanni Battista Alessandro'],
      ['W'.repeat(40), 'M'.repeat(40)],
      ['Massimiliano-Alessandro-Michelangelo-Gio', 'Maria'],
    ] as const) {
      const long = await box(left, right);
      expect(long.left).toBeGreaterThan(long.frame + 40);
      expect(long.right).toBeLessThan(1080 - long.frame - 40);
      expect(long.bottom).toBeLessThanOrEqual(short.bottom + 2);
    }
  });

  it('never asks another server for the letters of a name', async () => {
    const net = vi.spyOn(globalThis, 'fetch');
    await drawWeek({
      names: ['Giulia 💛', '李娜 Ωμέγα'],
      week: WEEK,
      weave: plain('SERENO', 'PIOVOSO'),
    });
    expect(net).not.toHaveBeenCalled();
  });
});

describe('drawPoster', () => {
  it('is an A4 sheet that can be printed, light enough to travel', async () => {
    const hearts = mondays('2026-01-05', 52).map((w, i) => ({ week: w, weave: motley(i) }));
    const png = await drawPoster({ names: ['Giulia', 'Marco'], hearts });
    expect(png.byteLength).toBeLessThan(4_000_000);
    const p = readPng(png);
    expect([p.width, p.height]).toEqual([2480, 3508]);
    expect(p.count(TO_COME)).toBeLessThan(2_000);
  }, 60_000);

  it('keeps a pale place for each heart to come', async () => {
    const poster = async (n: number) =>
      readPng(
        await drawPoster({
          names: ['W'.repeat(40), 'M'.repeat(40)],
          hearts: mondays('2026-01-05', n).map((w) => ({
            week: w,
            weave: plain('SERENO', 'FELICE'),
          })),
        }),
      );
    const [almost, begun] = [await poster(51), await poster(12)];
    const place = almost.count(TO_COME);
    expect(place).toBeGreaterThan(20_000);
    expect(begun.count(TO_COME) / place).toBeGreaterThan(39.5);
    expect(begun.count(TO_COME) / place).toBeLessThan(40.5);
    // Even under the longest names, the poster stays inside its frame.
    const frame = Array.from({ length: 400 }, (_, x) => x).find((x) => begun.at(x, 1700) === GOLD)!;
    const box = drawn(begun, frame);
    expect(box.left).toBeGreaterThan(frame + 60);
    expect(box.right).toBeLessThan(2480 - frame - 60);
    expect(box.bottom).toBeLessThan(3508 - frame - 60);
  }, 60_000);
});

/** The characters a TrueType file can draw (its `cmap` table, format 4). */
function letters(font: Buffer): Set<number> {
  const tables = font.readUInt16BE(4);
  const dir = Array.from({ length: tables }, (_, i) => 12 + 16 * i);
  const cmap = font.readUInt32BE(
    dir.find((d) => font.toString('latin1', d, d + 4) === 'cmap')! + 8,
  );
  const found = new Set<number>();
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
    const at = cmap + font.readUInt32BE(cmap + 8 + 8 * i);
    if (font.readUInt16BE(at) !== 4) continue;
    const segments = font.readUInt16BE(at + 6) / 2;
    const word = (column: number, k: number) =>
      at + 14 + column * 2 * segments + (column ? 2 : 0) + 2 * k;
    for (let k = 0; k < segments; k++) {
      const [end, start] = [font.readUInt16BE(word(0, k)), font.readUInt16BE(word(1, k))];
      const [delta, range] = [font.readUInt16BE(word(2, k)), font.readUInt16BE(word(3, k))];
      for (let c = start; c <= end && c < 0xffff; c++) {
        const glyph = range
          ? font.readUInt16BE(word(3, k) + range + 2 * (c - start))
          : (c + delta) & 0xffff;
        if (glyph) found.add(c);
      }
    }
  }
  return found;
}
