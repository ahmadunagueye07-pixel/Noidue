// Comptes à rebours (cahier §7) : badge « Tra 186 giorni » des projets,
// tuiles d'Oggi, « Insieme da … » et prochain anniversaire.
//
// Une date exacte donne des jours ; une date écrite à la main (« estate
// 2028 », « fine 2027 ») donne une durée approchée ; une durée relative
// (« tra circa 18 mesi ») reste telle quelle : on ne sait plus de quand
// elle part.
import type { CoupleState, LifeProjectDTO, ProjectType } from '../api/types';
import { dateRows, FESTA_HORIZON_DAYS, type DateIcon, type DateKind } from './couple-dates';
import { addDays, daysBetween, isCalendarDate, MESI, parseDateInput } from './dates';

export interface Quando {
  date: string;
  approx: boolean;
}

const SEASONS: Record<string, string> = {
  primavera: '04-01',
  estate: '07-01',
  autunno: '10-01',
  inverno: '01-15',
};
const PARTS: Record<string, string> = {
  inizio: '02-01',
  metà: '06-15',
  meta: '06-15',
  fine: '12-01',
};
// Words before the date (« entro l'estate », « nel 2029 »): whole words only.
const FILLER = /^(?:(?:entro|verso|a|ad|in|nel|nella|per|la|il|dopo|circa)\s+|(?:nell'|l'|all'))/;

function clean(text: string): string {
  let t = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/’/g, "'");
  for (let prev = ''; prev !== t; ) {
    prev = t;
    t = t.replace(FILLER, '');
  }
  return t;
}

/** `MM-DD` in `year`, or the next year when that day has passed. */
function nextOccurrence(monthDay: string, today: string, year?: number): string {
  const y = year ?? Number(today.slice(0, 4));
  const day = `${y}-${monthDay}`;
  return year === undefined && day < today ? `${y + 1}-${monthDay}` : day;
}

/** A date written by hand, as an absolute day; null when unknown, relative or past. */
export function parseQuando(text: string, today: string): Quando | null {
  const exact = parseDateInput(text);
  if (exact) return exact >= today ? { date: exact, approx: false } : null;
  const t = clean(text);
  let date: string | null = null;
  const year = /(?:^| )(\d{4})$/.exec(t)?.[1];
  const head = (year ? t.slice(0, -year.length) : t).trim();
  const y = year ? Number(year) : undefined;
  const month = MESI.indexOf(head);
  if (month >= 0) date = nextOccurrence(`${String(month + 1).padStart(2, '0')}-01`, today, y);
  else if (SEASONS[head]) date = nextOccurrence(SEASONS[head], today, y);
  else if (PARTS[head] && y) date = `${y}-${PARTS[head]}`;
  else if (head === 'fine anno' || head === "fine dell'anno") date = `${today.slice(0, 4)}-12-01`;
  else if (head === 'anno prossimo') date = `${Number(today.slice(0, 4)) + 1}-06-15`;
  else if (head === '' && y) date = `${y}-06-15`;
  if (!date || !isCalendarDate(date) || date < today) return null;
  return { date, approx: true };
}

function exactLabel(days: number): string | null {
  if (days < 0) return null;
  if (days === 0) return 'Oggi';
  if (days === 1) return 'Domani';
  return `Tra ${days} giorni`;
}

function approxLabel(days: number): string {
  const months = Math.round(days / 30.44);
  if (months <= 1) return 'Tra poche settimane';
  if (months < 12) return `Tra circa ${months} mesi`;
  if (months < 18) return 'Tra circa un anno';
  if (months < 24) return `Tra circa ${months} mesi`;
  return `Tra circa ${Math.round(months / 12)} anni`;
}

/** The badge of a project card; null when there is nothing honest to say. */
export function countdownLabel(
  p: Pick<LifeProjectDTO, 'targetDate' | 'targetLabel'>,
  today: string,
): string | null {
  if (p.targetDate) return exactLabel(daysBetween(today, p.targetDate));
  const label = p.targetLabel?.trim();
  if (!label) return null;
  if (/^tra\s/i.test(label)) return label.charAt(0).toUpperCase() + label.slice(1);
  const q = parseQuando(label, today);
  if (!q) return null;
  const days = daysBetween(today, q.date);
  return q.approx ? approxLabel(days) : exactLabel(days);
}

/** « Insieme da 1 anno e 4 mesi »; null for a day still to come. */
export function togetherLabel(since: string, today: string): string | null {
  if (!isCalendarDate(since) || since > today) return null;
  const [sy, sm, sd] = since.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  let months = (ty - sy) * 12 + (tm - sm);
  if (td < sd) months -= 1;
  if (months <= 0) {
    const days = daysBetween(since, today);
    if (days === 0) return 'Insieme da oggi';
    return `Insieme da ${days} ${days === 1 ? 'giorno' : 'giorni'}`;
  }
  const y = Math.floor(months / 12);
  const m = months % 12;
  const mesi = (n: number) => `${n} ${n === 1 ? 'mese' : 'mesi'}`;
  if (y === 0) return `Insieme da ${mesi(m)}`;
  const anni = `${y} ${y === 1 ? 'anno' : 'anni'}`;
  return `Insieme da ${anni}${m ? ` e ${mesi(m)}` : ''}`;
}

/** Next anniversary of `since` (today counts), 29 February on the 28th. */
export function nextAnniversary(since: string, today: string): { date: string; days: number } {
  const md = since.slice(5);
  let year = Number(today.slice(0, 4));
  const at = (y: number) => {
    const d = `${y}-${md}`;
    return isCalendarDate(d) ? d : `${y}-02-28`;
  };
  let date = at(year);
  if (date < today || date <= since) date = at(++year);
  if (date <= since) date = at(++year);
  return { date, days: daysBetween(today, date) };
}

export type CountdownIcon = ProjectType | DateIcon;

export interface CountdownTile {
  key: string;
  label: string;
  days: number;
  icon: CountdownIcon;
}

const TILE_LABEL: Partial<Record<DateKind, string>> = { ANNIVERSARIO: 'Anniversario' };

/**
 * Oggi's « Conti alla rovescia »: dated projects and « Le vostre date »,
 * nearest first. A holiday only within 30 days: it would always take a place.
 */
export function nearestCountdowns(
  state: Pick<CoupleState, 'projects' | 'since'> &
    Partial<Pick<CoupleState, 'dates' | 'me' | 'partner'>>,
  today: string,
  n = 3,
): CountdownTile[] {
  const tiles: CountdownTile[] = state.projects
    .filter((p) => p.targetDate && p.targetDate >= today)
    .map((p) => ({
      key: p.id,
      label: p.title,
      days: daysBetween(today, p.targetDate!),
      icon: p.type,
    }));
  for (const r of dateRows(state, today)) {
    if (r.kind === 'FESTA' && r.days > FESTA_HORIZON_DAYS) continue;
    tiles.push({
      key: r.key,
      label: TILE_LABEL[r.kind] ?? r.label,
      days: r.days,
      icon: r.icon,
    });
  }
  return tiles.sort((a, b) => a.days - b.days).slice(0, n);
}

/** A countdown tile: the big number, its unit, and what a screen reader says. */
export function tileText(t: Pick<CountdownTile, 'days' | 'label'>): {
  big: string;
  unit: string | null;
  a11y: string;
} {
  if (t.days <= 0) return { big: 'Oggi', unit: null, a11y: `${t.label}: oggi` };
  if (t.days === 1) return { big: '1', unit: 'giorno', a11y: `${t.label}: domani` };
  return { big: String(t.days), unit: 'giorni', a11y: `${t.label}: tra ${t.days} giorni` };
}

export { addDays };
