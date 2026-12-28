// Écran Noi : ce qu'on affiche, calculé ici (pur, testé) — l'écran ne fait
// que le rendre. Les phrases restent neutres : on ne connaît pas les genres.
import type {
  LifeProjectDTO,
  Mood,
  MoodBlock,
  Partner,
  ProjectType,
  TodayDTO,
  WeekDay,
} from '../api/types';
import { togetherLabel } from './countdown';
import { inDays, nextStart, type CycleData } from './cycle';
import { daysBetween, parseDateInput, shortItalianDate, toDateInput } from './dates';
import { formatEuro } from './money';
import { isLow, MOOD_LABEL } from './moods';

// ── Projets ────────────────────────────────────────────────────────────────

/** Même texte que la notification envoyée au partenaire (serveur, project-templates.ts). */
const VERSO: Record<ProjectType, string> = {
  MATRIMONIO: 'il vostro matrimonio',
  VIAGGIO: 'il vostro viaggio',
  CASA: 'casa vostra',
  BEBE: 'il vostro bebè',
  STUDI: 'il vostro traguardo',
  NUOVA_VITA: 'la vostra nuova vita',
  ALTRO: 'il vostro progetto',
};

export function celebrationText(type: ProjectType): string {
  return `Tappa completata · Un passo in più verso ${VERSO[type]}`;
}

export interface Progress {
  done: number;
  total: number;
  pct: number;
  label: string;
  /** Index of the first step still to do (it gets « Segna come fatto »); -1 if none. */
  current: number;
}

export function projectProgress(p: Pick<LifeProjectDTO, 'steps'>): Progress {
  const total = p.steps.length;
  if (!total) return { done: 0, total: 0, pct: 0, label: 'Nessuna tappa, per ora', current: -1 };
  const done = p.steps.filter((s) => s.done).length;
  const pct = Math.round((done / total) * 100);
  return {
    done,
    total,
    pct,
    label: `${done} di ${total} ${total === 1 ? 'tappa' : 'tappe'}`,
    current: p.steps.findIndex((s) => !s.done),
  };
}

/** Under a closed project: what comes next. null before its first step. */
export function nextStepLine(p: Pick<LifeProjectDTO, 'steps'>): string | null {
  if (!p.steps.length) return null;
  const next = p.steps.find((s) => !s.done);
  return next ? `Prossima tappa: ${next.title}` : 'Tutte le tappe sono fatte. Che bello.';
}

const FONDO: Record<ProjectType, string> = {
  MATRIMONIO: 'Fondo matrimonio',
  VIAGGIO: 'Fondo viaggio',
  CASA: 'Fondo casa',
  BEBE: 'Fondo bebè',
  STUDI: 'Fondo studio',
  NUOVA_VITA: 'Fondo nuova vita',
  ALTRO: 'Fondo',
};

type Fund = Pick<LifeProjectDTO, 'type' | 'goalCents' | 'savedCents'>;

export function hasFund(p: Fund): boolean {
  return p.goalCents !== null || p.savedCents > 0;
}

export function fundLine(p: Fund): string {
  const saved = formatEuro(p.savedCents);
  return p.goalCents
    ? `${FONDO[p.type]} · ${saved} di ${formatEuro(p.goalCents)}`
    : `${FONDO[p.type]} · ${saved}`;
}

/** Width of the fund bar; full once the goal is reached. */
export function fundPct(p: Fund): number {
  if (!p.goalCents) return 0;
  return Math.min(100, Math.round((p.savedCents / p.goalCents) * 100));
}

/** « Finanze insieme » (V1): what the couple put aside across project funds. */
export function financeView(projects: Fund[]): { amount: string | null; line: string } {
  if (!projects.some(hasFund))
    return { amount: null, line: 'Ancora nessun fondo: apritelo da un progetto.' };
  const total = projects.reduce((n, p) => n + p.savedCents, 0);
  return { amount: formatEuro(total), line: 'messi da parte per i vostri progetti' };
}

export type OwnerTone = 'me' | 'partner' | 'together';

export function ownerBadge(
  ownerId: string | null,
  me: Partner,
  partner: Partner | null,
): { label: string; tone: OwnerTone } {
  if (ownerId !== null && ownerId === me.id) return { label: me.firstName || 'Tu', tone: 'me' };
  if (ownerId !== null && ownerId === partner?.id)
    return { label: partner.firstName || 'Partner', tone: 'partner' };
  return { label: 'Insieme', tone: 'together' };
}

/** « Quando » as typed: an exact date also drives the countdown. */
export function targetFromQuando(text: string): {
  targetLabel: string | null;
  targetDate: string | null;
} {
  const t = text.trim().slice(0, 60);
  if (!t) return { targetLabel: null, targetDate: null };
  return { targetLabel: t, targetDate: parseDateInput(t) };
}

export function quandoText(p: Pick<LifeProjectDTO, 'targetLabel' | 'targetDate'>): string {
  return p.targetLabel ?? (p.targetDate ? toDateInput(p.targetDate) : '');
}

// ── Météo et semaine ───────────────────────────────────────────────────────

const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

/** One of the two in « Meteo di noi »: how it goes today, or that it is still to come. */
export function moodRow(name: string, mood: Mood | null): { text: string; a11y: string } {
  const text = mood ? MOOD_LABEL[mood] : 'Non ancora';
  return { text, a11y: `${name}, oggi: ${mood ? text : 'non ancora'}` };
}

export function weekLetter(label: string): string {
  return label.charAt(0);
}

function dayTitle(day: string, isToday: boolean): string {
  const d = new Date(`${day}T12:00:00Z`);
  const name = GIORNI[d.getUTCDay()]!;
  const n = d.getUTCDate();
  return isToday ? `Oggi, ${name} ${n}` : `${name.charAt(0).toUpperCase()}${name.slice(1)} ${n}`;
}

/** Under the week, until a day is touched: only once there is one to see again. */
export function weekHint(week: WeekDay[]): string | null {
  const today = week.findIndex((w) => w.isToday);
  const behind = today < 0 ? [] : week.slice(0, today);
  return behind.some((w) => w.mine || w.partner) ? 'Tocca un giorno per rivederlo.' : null;
}

/** The box under the week strip, for the day touched. */
export function dayDetail(
  w: WeekDay,
  me: string,
  partner: string,
): { title: string; line: string; sky: string } {
  const missing = w.isToday ? 'non ancora' : '—';
  const label = (m: WeekDay['mine']) => (m ? MOOD_LABEL[m] : missing);
  let sky: string;
  if (w.sky) sky = w.sky.testo;
  else if (!w.isToday) sky = 'Nessun cielo, quel giorno.';
  else if (!w.mine) sky = 'Il cielo arriva quando scegli il tuo meteo.';
  else sky = `Il cielo arriva quando anche ${partner} sceglie il suo.`;
  return {
    title: dayTitle(w.day, w.isToday),
    line: `${me}: ${label(w.mine)} · ${partner}: ${label(w.partner)}`,
    sky,
  };
}

/** The arch of « Meteo di noi »: today's sky, else yesterday's, dimmed. */
export function skyView(mood: MoodBlock | null): { title: string; icon: string; dim: boolean } {
  if (mood?.sky) return { title: mood.sky.testo, icon: mood.sky.icona, dim: false };
  const i = mood?.week.findIndex((w) => w.isToday) ?? -1;
  const yesterday = i > 0 ? mood!.week[i - 1]!.sky : null;
  if (yesterday) return { title: `Ieri: ${yesterday.testo}`, icon: yesterday.icona, dim: true };
  return { title: 'Il cielo si sta formando', icon: 'cloud-sun', dim: true };
}

/** « Un gesto per … »: only when the partner is low; first in the card when both are. */
export function gestureBox(mood: MoodBlock | null): 'hero' | 'normal' | null {
  if (!mood || !isLow(mood.partner)) return null;
  return isLow(mood.mine) ? 'hero' : 'normal';
}

// ── En-tête et cartes pratiques ────────────────────────────────────────────

/** « Insieme da 1 anno e 4 mesi · Firenze »; null when the couple told us nothing yet. */
export function storyLine(since: string | null, city: string | null, today: string): string | null {
  const parts = [since ? togetherLabel(since, today) : null, city?.trim() || null].filter(
    (x): x is string => !!x,
  );
  return parts.length ? parts.join(' · ') : null;
}

/** 1046 → « 1.046 », as Italians write it. */
const count = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, '.');

export interface StoryNumber {
  n: string;
  label: string;
}

/**
 * The couple in three numbers, once a first evening is done: before that, and
 * for a flame that is out, there is nothing to count and nothing to blame.
 */
export function storyNumbers(
  t: Pick<TodayDTO, 'day' | 'couple' | 'flame'>,
  since: string | null,
): StoryNumber[] {
  const { daysTogether, evenings } = t.couple;
  if (evenings === 0) return [];
  const days = since ? Math.max(1, daysBetween(since, t.day)) : daysTogether;
  const flame = t.flame?.days ?? 0;
  const of = (n: number, one: string, many: string) => ({
    n: count(n),
    label: n === 1 ? one : many,
  });
  return [
    since
      ? of(days, 'giorno insieme', 'giorni insieme')
      : of(days, 'giorno su Noidue', 'giorni su Noidue'),
    of(evenings, 'serata condivisa', 'serate condivise'),
    ...(flame > 0 ? [of(flame, 'giorno di fiamma', 'giorni di fiamma')] : []),
  ];
}

/** The way back to the evenings already lived, among the memories. */
export function eveningsLine(evenings: number): string {
  return evenings === 1
    ? 'La prima è già qui, da rileggere quando volete.'
    : `${count(evenings)}, da rileggere quando volete.`;
}

export interface CycleView {
  date: string | null;
  line: string;
  status: string | null;
  action: string;
  partnerLine: string | null;
}

export function cycleView(
  mine: CycleData | null,
  shared: boolean,
  partnerNext: string | null,
  partner: string,
  today: string,
): CycleView {
  if (mine) {
    const next = nextStart(mine.lastStart, mine.length, today);
    return {
      date: shortItalianDate(next),
      line: `prossimo inizio, ${inDays(daysBetween(today, next))}`,
      status: shared ? `Condiviso con ${partner}` : 'Visibile solo a te',
      action: shared ? 'Non condividere più' : `Condividi con ${partner}`,
      partnerLine: partnerNext ? `${partner}: ${shortItalianDate(partnerNext)}` : null,
    };
  }
  if (partnerNext)
    return {
      date: shortItalianDate(partnerNext),
      line: `prossimo inizio di ${partner}, ${inDays(daysBetween(today, partnerNext))}`,
      status: `Condiviso da ${partner}`,
      action: 'Aggiungi il tuo',
      partnerLine: null,
    };
  return {
    date: null,
    line: 'Solo per te, se ti serve: le date restano sul telefono.',
    status: null,
    action: 'Aggiungi le date',
    partnerLine: null,
  };
}
