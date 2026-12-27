// Les images à garder : le cœur d'une semaine, sa phrase écrite à deux, et
// l'affiche de toute une année. Des couleurs, des prénoms et des dates, jamais
// une réponse ; seule l'image de la phrase, demandée depuis sa page, la porte.
import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createElement, type CSSProperties, type ReactNode } from 'react';
import { ImageResponse } from 'next/og';
import { GIORNI } from './bulletin';
import { addDays, daysBetween, weekStart } from './day';
import {
  cut,
  HEART,
  HEART_BOX,
  HEM,
  HEM_WIDTH,
  isThrough,
  LOOM,
  OVER,
  shades,
  strands,
  way,
  YEAR_OF_HEARTS,
  type Side,
  type Weave,
} from './filo';
import { wholeOf, type Prompt } from './sentence-content';

/** First names, the partner on the left of the heart first. */
export type Names = readonly [string | null, string | null];

/** What an image is drawn from. */
export interface WeekPicture {
  names: Names;
  /** Its Monday. */
  week: string;
  weave: Weave;
}
export interface PosterPicture {
  names: Names;
  /** Oldest first. */
  hearts: { week: string; weave: Weave }[];
}
/** The only one with something they wrote. */
export interface SentencePicture extends WeekPicture {
  prompt: Prompt;
  /** Of the one who began, then of the one who ended. */
  halves: readonly [string, string];
  /** When the second one was sealed. */
  day: string;
}

// ─── Words ─────────────────────────────────────────────────────────────────

const MESI = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];
const month = (day: string) => MESI[Number(day.slice(5, 7)) - 1]!;
const year = (day: string) => day.slice(0, 4);
/** The first of a month is « il primo ». */
const date = (day: string) => (day.endsWith('-01') ? '1°' : String(Number(day.slice(8))));
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The characters our font can draw. For any other one, the image library would
 * ask a public server for a font, with what was written in the request.
 */
export const WRITABLE =
  /^[\u0020-\u007E\u00A0-\u00B4\u00B6-\u017F\u01CD-\u01DC\u01F8-\u021B\u0400-\u045F\u1EA0-\u1EF9\u2010-\u2014\u2018-\u201A]$/;

function written(text: string | null): string {
  const letters = [...(text ?? '').normalize('NFC').replace(/\s/g, ' ')];
  return letters
    .filter((c) => WRITABLE.test(c))
    .join('')
    .replace(/ +/g, ' ')
    .trim();
}

/** More letters than this take two lines, one for each name. */
const ONE_LINE = 31;

/** « Giulia e Marco », « Marco ed Elena » ; null unless both can be written. */
function together(names: Names): string[] | null {
  const [left, right] = [written(names[0]), written(names[1])];
  if (!left || !right) return null;
  const joined = `${/^[eèéêë]/i.test(right) ? 'ed' : 'e'} ${right}`;
  return left.length + joined.length < ONE_LINE ? [`${left} ${joined}`] : [left, joined];
}

/** The lines of an image: its title, then when it was. */
export interface Words {
  title: string[];
  line: string;
}

export function weekWords(names: Names, week: string): Words {
  const end = addDays(week, 6);
  // « otto » and « undici » begin with a vowel.
  const on = (preposition: 'dal' | 'al', day: string) =>
    /-(08|11)$/.test(day) ? `${preposition}l'${date(day)}` : `${preposition} ${date(day)}`;
  let from = on('dal', week);
  if (month(week) !== month(end)) from += ` ${month(week)}`;
  if (year(week) !== year(end)) from += ` ${year(week)}`;
  return {
    title: together(names) ?? ['La nostra settimana'],
    line: capital(`${from} ${on('al', end)} ${month(end)} ${year(end)}`),
  };
}

export function posterWords(names: Names, weeks: readonly string[]): Words {
  const who = together(names);
  const what = weeks.length >= YEAR_OF_HEARTS ? 'un anno a doppio filo' : 'a doppio filo';
  // A week belongs to the month where most of it is.
  const months = [weeks[0]!, weeks.at(-1)!].map((w) => {
    const day = addDays(w, 3);
    return `${month(day)} ${year(day)}`;
  });
  return {
    title: who ? [...who.slice(0, -1), `${who.at(-1)},`, what] : [capital(what)],
    line: [...new Set(months)].join(' – '),
  };
}

/** A half without the little drawings of a phone; null when one of its letters is not ours. */
function legible(half: string): string | null {
  const foreign = [...half.normalize('NFC')].some(
    (c) => /[\p{L}\p{N}]/u.test(c) && !WRITABLE.test(c),
  );
  return foreign ? null : written(half) || null;
}

/** The sentence, then who and when; null rather than a sentence with holes in it. */
export function sentenceWords(
  p: Omit<SentencePicture, 'week' | 'weave'>,
): { text: string; lines: string[] } | null {
  const [first, second] = [legible(p.halves[0]), legible(p.halves[1])];
  if (!first || !second) return null;
  const weekday = GIORNI[daysBetween(weekStart(p.day), p.day)];
  const evening = `${weekday} ${date(p.day)} ${month(p.day)} ${year(p.day)}`;
  const who = together(p.names);
  let lines = [...(who ?? []), evening];
  if (!who) lines = [capital(evening)];
  else if (`${who[0]}${evening}`.length < 45 && who.length === 1) lines = [`${who[0]}, ${evening}`];
  return { text: wholeOf(p.prompt, first, second), lines };
}

// ─── Hearts ────────────────────────────────────────────────────────────────
// The same drawing as in the app (components/filo.tsx).

const PAPER = '#fdf7ee';
const BORDEAUX = '#6e2434';
const SOFT = '#6b5e57';
const GOLD = '#dfc495';
/** The bare heart, and the place of one still to come. */
const BARE = '#f3e5d5';

function layer(weave: Weave, side: Side): string {
  const ribbons = strands(weave, side).map(
    ({ d, color }) =>
      `<path d="${d}" stroke="${cut(color)}" stroke-width="10"/><path d="${d}" stroke="${color}" stroke-width="8.9"/>`,
  );
  const stitches = weave[side]
    .map((t, i) => (isThrough(t) ? way(side, i, -3.2) + way(side, i, 3.2) : ''))
    .join('');
  return `${ribbons.join('')}<path d="${stitches}" stroke="#fff6ea" stroke-opacity=".62" stroke-width=".42" stroke-dasharray="1.5 1.1"/>`;
}

/** `id` keeps the clips of this heart apart from those of its neighbours. */
function heart(weave: Weave, id: string, shadow = '#e9d3c3'): string {
  const right = layer(weave, 'right');
  const dips = shades(weave).map(({ along, d }) => `<path d="${d}" fill="url(#${along})"/>`);
  const hem = `<path d="${HEART}" fill="none" stroke="${HEM}" stroke-width="${HEM_WIDTH}"/>`;
  return `<clipPath id="${id}"><path d="${HEART}"/></clipPath>
<path d="${HEART}" transform="translate(2 3.4) rotate(45)" fill="${shadow}"/>
<g transform="rotate(45)">
<path d="${HEART}" fill="${BARE}"/>
<g clip-path="url(#${id})">
<path d="${LOOM}" fill="none" stroke="#e2cdb8" stroke-width=".5"/>
<g fill="none">${right}${layer(weave, 'left')}<g clip-path="url(#over)">${right}</g></g>
${dips.join('')}
</g>
${weave.hem ? hem : ''}
</g>`;
}

/** All in one drawing: many times faster than an image for each heart. */
function drawing(width: number, height: number, hearts: string): string {
  const stops = [
    [0, 0.34],
    [0.2, 0],
    [0.8, 0],
    [1, 0.34],
  ].map(([at, o]) => `<stop offset="${at}" stop-color="#2b0d14" stop-opacity="${o}"/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
<defs>
<clipPath id="over"><path d="${OVER}"/></clipPath>
<linearGradient id="x">${stops.join('')}</linearGradient>
<linearGradient id="y" x1="0" y1="0" x2="0" y2="1">${stops.join('')}</linearGradient>
</defs>
${hearts}
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

const placed = (x: number, y: number, content: string) =>
  `<g transform="translate(${x - HEART_BOX.x} ${y - HEART_BOX.y})">${content}</g>`;

// ─── Pages ─────────────────────────────────────────────────────────────────

const box = (style: CSSProperties, ...children: ReactNode[]) =>
  createElement('div', { style: { display: 'flex', ...style } }, ...children);

const image = (src: string, width: number, height: number, style: CSSProperties = {}) =>
  createElement('img', { src, width, height, style });

const LINE = 1.06;
/** Wider than our letters are, on average: a title rarely needs to be cut. */
const LETTER = 0.44;

/** One line for each: a name that never ends is cut, it stays on the page. */
const oneLine = (text: string, key: number) =>
  createElement(
    'div',
    { key, style: { display: 'block', maxWidth: '100%', wordBreak: 'break-word', lineClamp: 1 } },
    // A space must not leave the end of it behind.
    text.replace(/ /g, '\u00a0'),
  );

const ITALIC = { fontFamily: 'Cormorant Garamond', fontStyle: 'italic' } as const;

/** As large as its place allows. */
function heading(lines: string[], width: number, height: number, max: number) {
  const longest = Math.max(...lines.map((l) => l.length));
  const size = Math.min(max, height / (lines.length * LINE), width / (longest * LETTER));
  return box(
    {
      width,
      height,
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      ...ITALIC,
      fontSize: Math.floor(size),
      lineHeight: LINE,
    },
    ...lines.map(oneLine),
  );
}

/** What a word takes on a line, for a size of 1: rather too much than too little. */
const wide = (word: string) =>
  [...word].reduce((w, c) => w + (/[\p{Lu}\u0400-\u045Fmw@%&—]/u.test(c) ? 0.86 : 0.42), 0);

const LEAD = 1.16;

/** A whole sentence, as large as its place allows. */
function paragraph(text: string, width: number, height: number, max: number) {
  const fits = (size: number) => {
    const room = width / size;
    let [lines, used] = [1, 0];
    for (const word of text.split(' ')) {
      const long = wide(word);
      if (used && used + long > room) [lines, used] = [lines + 1, 0];
      // A word longer than a line is cut where the line ends.
      const cuts = Math.floor(long / room);
      lines += cuts;
      used += long - cuts * room + wide(' ');
    }
    return lines * size * LEAD <= height;
  };
  let size = max;
  while (size > 24 && !fits(size)) size -= 1;
  return box(
    { width, height, alignItems: 'center', justifyContent: 'center' },
    createElement(
      'div',
      {
        style: {
          display: 'block',
          maxWidth: '100%',
          textAlign: 'center',
          wordBreak: 'break-word',
          ...ITALIC,
          fontSize: size,
          lineHeight: LEAD,
        },
      },
      text,
    ),
  );
}

const DAY = { background: PAPER, color: BORDEAUX };
const NIGHT = { background: BORDEAUX, color: '#fff6ea' };

/** A sheet of paper with a thin gold line around it. */
const sheet = (look: CSSProperties, inset: number, line: number, ...children: ReactNode[]) =>
  box(
    { width: '100%', height: '100%', ...look, padding: inset },
    box(
      {
        flex: 1,
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        border: `${line}px solid ${GOLD}`,
      },
      ...children,
    ),
  );

let files: Promise<[Buffer, Buffer]> | null = null;

/** Read once. Both paths are written in full: that is how the build finds them. */
function fontFiles(): Promise<[Buffer, Buffer]> {
  files ??= Promise.all([
    readFile(path.join(process.cwd(), 'assets/fonts/CormorantGaramond_600SemiBold_Italic.ttf')),
    readFile(path.join(process.cwd(), 'assets/fonts/Nunito_600SemiBold.ttf')),
  ]).catch((err: unknown) => {
    files = null;
    throw err;
  });
  return files;
}

const signature = (color: string) =>
  box({ marginBottom: 44, ...ITALIC, fontSize: 40, color }, 'Noidue');

type Png = Uint8Array<ArrayBuffer>;

async function png(page: ReturnType<typeof box>, width: number, height: number): Promise<Png> {
  const [cormorant, nunito] = await fontFiles();
  const picture = new ImageResponse(page, {
    width,
    height,
    fonts: [
      { name: 'Cormorant Garamond', data: cormorant, weight: 600, style: 'italic' },
      { name: 'Nunito', data: nunito, weight: 600, style: 'normal' },
    ],
  });
  return new Uint8Array(await picture.arrayBuffer());
}

/** 1080 × 1350: the shape of a picture to post or to send. */
export function drawWeek(p: WeekPicture): Promise<Png> {
  const { title, line } = weekWords(p.names, p.week);
  const { width, height } = HEART_BOX;
  const page = sheet(
    DAY,
    44,
    2,
    image(drawing(width, height, placed(0, 0, heart(p.weave, 'h'))), 800, (800 * height) / width, {
      marginTop: 92,
    }),
    box(
      { flexDirection: 'column', alignItems: 'center', marginTop: 10 },
      heading(title, 860, 150, 96),
      box({ marginTop: 6, fontFamily: 'Nunito', fontSize: 34, color: SOFT }, line),
    ),
    signature('#a07c3c'),
  );
  return png(page, 1080, 1350);
}

/** The same shape, in the colours of the evening they read it; the heart alone if they cannot. */
export function drawSentence(p: SentencePicture): Promise<Png> {
  const words = sentenceWords(p);
  if (!words) return drawWeek(p);
  const { width, height } = HEART_BOX;
  const drawnHeart = placed(0, 0, heart(p.weave, 'h', '#551a28'));
  const page = sheet(
    NIGHT,
    44,
    2,
    image(drawing(width, height, drawnHeart), 440, (440 * height) / width, { marginTop: 64 }),
    paragraph(words.text, 850, 500, 84),
    box(
      {
        width: 860,
        height: 130,
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'Nunito',
        fontSize: 32,
        lineHeight: 1.3,
        color: '#f3d9d3',
      },
      ...words.lines.map(oneLine),
    ),
    signature(GOLD),
  );
  return png(page, 1080, 1350);
}

const COLUMNS = 7;
const ROWS = Math.ceil(YEAR_OF_HEARTS / COLUMNS);
const GAP = 12;

/** An A4 sheet at 300 dots per inch: a place for each heart of a year. */
export function drawPoster(p: PosterPicture): Promise<Png> {
  const { title, line } = posterWords(
    p.names,
    p.hearts.map((h) => h.week),
  );
  const [stepX, stepY] = [HEART_BOX.width + GAP, HEART_BOX.height + GAP];
  const [width, height] = [COLUMNS * stepX - GAP, ROWS * stepY - GAP];
  const places = Array.from({ length: YEAR_OF_HEARTS }, (_, i) => {
    const row = Math.floor(i / COLUMNS);
    const inRow = Math.min(COLUMNS, YEAR_OF_HEARTS - row * COLUMNS);
    const x = (i % COLUMNS) * stepX + ((COLUMNS - inRow) * stepX) / 2;
    const h = p.hearts[i];
    return placed(
      x,
      row * stepY,
      h ? heart(h.weave, `h${i}`) : `<path d="${HEART}" transform="rotate(45)" fill="${BARE}"/>`,
    );
  });
  const page = sheet(
    DAY,
    110,
    4,
    box({ marginTop: 170 }, heading(title, 2020, 470, 190)),
    image(drawing(width, height, places.join('')), 1960, (1960 * height) / width),
    box({ marginBottom: 190, fontFamily: 'Nunito', fontSize: 58 }, line),
  );
  return png(page, 2480, 3508);
}
