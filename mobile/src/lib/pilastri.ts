// Les trois piliers de Noidue, sur Oggi : ascoltarsi (le meteo des deux),
// giocare (les jeux et la sfida), costruire (les dates et les projets). Une
// ligne chacun : ce qui compte maintenant, et la porte de l'onglet.
import type { CoupleState, GiochiDTO, Mood, MoodBlock } from '../api/types';
import { nearestCountdowns, type CountdownIcon } from './countdown';
import { sfidaView } from './giochi';
import { MOOD_LABEL } from './moods';

export interface PillarRow {
  label: 'Ascoltarsi' | 'Giocare' | 'Costruire';
  title: string;
  line: string;
  icon: { sky: string } | { mood: Mood } | { count: CountdownIcon } | null;
}

const low = (m: Mood) => MOOD_LABEL[m].toLowerCase();

export function listenRow(mood: MoodBlock | null, partner: string): PillarRow {
  const label = 'Ascoltarsi';
  const { mine, partner: theirs, sky } = mood ?? { mine: null, partner: null, sky: null };
  if (mine && theirs && sky)
    return {
      label,
      title: sky.testo,
      line: `Tu: ${low(mine)} · ${partner}: ${low(theirs)}`,
      icon: { sky: sky.icona },
    };
  if (mine)
    return {
      label,
      title: `Il tuo meteo: ${low(mine)}`,
      line: `${partner} non ha ancora scelto il suo.`,
      icon: { mood: mine },
    };
  if (theirs)
    return {
      label,
      title: `Il meteo di ${partner}: ${low(theirs)}`,
      line: 'E tu, come stai?',
      icon: { mood: theirs },
    };
  return {
    label,
    title: 'Come stai, oggi?',
    line: `Scegli il tuo meteo: lo vedrà anche ${partner}.`,
    icon: { sky: 'cloud-sun' },
  };
}

/** `v` undefined: Giochi has not answered yet, or cannot. */
export function playRow(v: GiochiDTO | undefined, partner: string): PillarRow {
  const row = (title: string, line: string): PillarRow => ({
    label: 'Giocare',
    title,
    line,
    icon: null,
  });
  if (!v) return row('Giochi per voi due', 'Due minuti, o una serata intera.');
  // The server puts first the games that wait for me.
  for (const p of v.partite) {
    const name = v.games.find((g) => g.id === p.gameId)?.name;
    if (!name || p.state === 'WAIT') continue;
    if (p.state === 'OPEN')
      return row(`${name}: ora si scopre`, 'Le vostre due parti sono pronte.');
    return p.partnerSealed
      ? row(`${partner} ti aspetta in ${name}`, 'La sua parte è sigillata: tocca a te.')
      : row(`${name}, una partita aperta`, 'Tocca a te, quando vuoi.');
  }
  return row(v.sfida.title, `Sfida della settimana · ${sfidaView(v).line}`);
}

function when(days: number): string {
  if (days <= 0) return 'oggi';
  return days === 1 ? 'domani' : `tra ${days} giorni`;
}

/** Three short lines on the narrowest phone. */
const THEN_MAX = 72;

/** The dates after the first: the second one only if it holds, never half a date. */
function thenLine(dates: readonly { label: string; days: number }[]): string {
  const [one, ...more] = dates.map((d) => `${d.label}, ${when(d.days)}`);
  const all = `Poi: ${[one, ...more].join(' · ')}`;
  return all.length <= THEN_MAX ? all : `Poi: ${one}`;
}

/** The three nearest dates in one line; without any, the next step of a project. */
export function buildRow(
  state: Parameters<typeof nearestCountdowns>[0] | CoupleState | undefined,
  today: string,
): PillarRow {
  const label = 'Costruire';
  const [first, ...then] = state ? nearestCountdowns(state, today, 3) : [];
  if (first)
    return {
      label,
      title: `${first.label}, ${when(first.days)}`,
      line: then.length ? thenLine(then) : 'Le vostre date e i vostri progetti.',
      icon: { count: first.icon },
    };
  for (const p of state?.projects ?? []) {
    const next = p.steps.find((s) => !s.done);
    if (next)
      return {
        label,
        title: p.title,
        line: `Prossima tappa: ${next.title}`,
        icon: { count: p.type },
      };
  }
  return {
    label,
    title: 'I vostri progetti',
    line: 'Una casa, un viaggio, una data da segnare.',
    icon: null,
  };
}
