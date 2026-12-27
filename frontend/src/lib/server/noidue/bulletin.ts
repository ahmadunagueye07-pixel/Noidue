// « Il bollettino della domenica » : la semaine finie, racontée comme la météo
// à la radio. Le même texte pour les deux, jamais une note, jamais un reproche.
// Les phrases sont composées ici ; les prévisions et les gestes viennent de
// content/bollettino.it.json. À relire par un natif.
import bollettino from '../../../../content/bollettino.it.json';
import { addDays, daysBetween, weekStart } from './day';
import type { HeartDay, Meteo } from './filo';
import type { BulletinDTO } from './types';

/** From the lightest to the heaviest. */
const SKIES = ['sole', 'arcobaleno', 'nuvole', 'pioggia', 'tempesta'] as const;
export type Cielo = (typeof SKIES)[number];

export const GIORNI = [
  'lunedì',
  'martedì',
  'mercoledì',
  'giovedì',
  'venerdì',
  'sabato',
  'domenica',
];

/** The sky of the two of them that day: rain on one side and sun on the other make a rainbow. */
export function skyOf(day: HeartDay): Cielo | null {
  const moods = [day.left.mood, day.right.mood].filter((m): m is Meteo => m !== null);
  const has = (...some: Meteo[]) => moods.some((m) => some.includes(m));
  if (!moods.length) return null;
  if (has('TEMPESTOSO')) return 'tempesta';
  const sunny = has('SERENO', 'FELICE');
  if (has('PIOVOSO')) return sunny ? 'arcobaleno' : 'pioggia';
  return sunny ? 'sole' : 'nuvole';
}

/** « una tempesta giovedì », « due temporali, martedì e giovedì », « più di un temporale ». */
function happened(sky: Exclude<Cielo, 'sole'>, days: number[]): string {
  const [first, second] = days.map((i) => GIORNI[i]);
  if (days.length > 2)
    return {
      arcobaleno: 'più di un arcobaleno',
      nuvole: 'nuvole di passaggio',
      pioggia: 'pioggia a più riprese',
      tempesta: 'più di un temporale',
    }[sky];
  if (second)
    return {
      arcobaleno: `due arcobaleni, ${first} e ${second}`,
      nuvole: `qualche nuvola ${first} e ${second}`,
      pioggia: `un po' di pioggia ${first} e ${second}`,
      tempesta: `due temporali, ${first} e ${second}`,
    }[sky];
  return {
    arcobaleno: `un arcobaleno ${first}`,
    nuvole: `qualche nuvola ${first}`,
    pioggia: `un po' di pioggia ${first}`,
    tempesta: `una tempesta ${first}`,
  }[sky];
}

/** When the last sky of the week was not a clear one. */
const ENDS = {
  nuvole: "Poi, un po' di riposo.",
  pioggia: 'Per fortuna, un ombrello basta per due.',
  tempesta: 'E le tempeste passano.',
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface Seen<S extends Cielo = Cielo> {
  /** 0 = lunedì */
  i: number;
  sky: S;
}

function weather(days: readonly HeartDay[]): string {
  const seen = days.flatMap((d, i): Seen[] => {
    const sky = skyOf(d);
    return sky ? [{ i, sky }] : [];
  });
  const last = seen.at(-1);
  if (!last) return 'Una settimana senza meteo: sono bastate le parole.';
  const others = seen.filter((d): d is Seen<Exclude<Cielo, 'sole'>> => d.sky !== 'sole');
  const heaviest = [...others].sort((a, b) => SKIES.indexOf(b.sky) - SKIES.indexOf(a.sky))[0];
  if (!heaviest) {
    if (seen.length === 1) return `${capital(GIORNI[last.i]!)} c'era il sole.`;
    return seen.length > 4
      ? 'Sole per tutta la settimana.'
      : 'Sole, ogni volta che avete guardato il cielo.';
  }

  const worst = heaviest.sky;
  const its = others.filter((d) => d.sky === worst).map((d) => d.i);
  const what = happened(worst, its);
  const sunny = seen.length - others.length;
  const mostlySunny = sunny >= 2 && sunny >= 2 * others.length;
  let told: string;
  if (mostlySunny) told = `Quasi sempre sereno, con ${what}.`;
  else if (sunny) told = `Settimana variabile, con ${what}.`;
  else if (seen.length === 1) told = `${capital(what)}.`;
  else if (worst === 'tempesta') told = `Settimana mossa, con ${what}.`;
  else if (worst === 'pioggia')
    told = its.length < seen.length ? `Settimana di nuvole, con ${what}.` : 'Settimana di pioggia.';
  else {
    const rainbows = others.filter((d) => d.sky === 'arcobaleno').map((d) => d.i);
    const hazy = seen.length - rainbows.length;
    if (!rainbows.length) told = 'Settimana di nuvole leggere.';
    else if (!hazy) told = 'Settimana di arcobaleni.';
    else if (hazy < rainbows.length) told = `Settimana di arcobaleni, con ${what}.`;
    else told = `Settimana di nuvole leggere, con ${happened('arcobaleno', rainbows)}.`;
  }

  const cloud = others.filter((d) => d.sky !== 'arcobaleno').at(-1);
  if (!cloud) return told;
  if (cloud.i === last.i) return `${told} ${ENDS[cloud.sky as keyof typeof ENDS]}`;
  const after = seen.filter((d) => d.i > cloud.i);
  return sunny && !mostlySunny && after.length > 1
    ? `${told} Schiarite da ${GIORNI[after[0]!.i]}.`
    : `${told} Poi è tornato il sole.`;
}

/** The same words for every couple in a given week, in turn. */
function inTurn(list: readonly string[], week: string): string {
  const n = Math.floor(daysBetween('2026-01-05', week) / 7); // a Monday
  return list[((n % list.length) + list.length) % list.length]!;
}

export function bulletinOf(days: readonly HeartDay[], week: string, today: string): BulletinDTO {
  // A forecast is for the days that come: on its Sunday, then the week after.
  const fresh = weekStart(today) <= addDays(week, 7);
  return {
    text: weather(days),
    forecast: fresh ? inTurn(bollettino.previsioni, week) : null,
    gesture: fresh ? inTurn(bollettino.gesti, week) : null,
  };
}
