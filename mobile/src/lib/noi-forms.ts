// Formulaires de Noi (histoire du couple, cycle, fondo) : ce qui est tapé
// devient une valeur propre, ou un message doux — jamais NaN, jamais un 400.
import type { ProjectPatch } from '../api/couple-hooks';
import type { LifeProjectDTO } from '../api/types';
import { isValidCycle, type CycleData } from './cycle';
import { parseDateInput } from './dates';
import { formatEuro, parseEuroInput } from './money';
import { quandoText, targetFromQuando } from './noi';

export type FormResult<T> = { ok: true; value: T } | { ok: false; error: string };

const PAST_DATE = 'Scrivi una data passata, per esempio 14/02/2024.';
const CYCLE_DATE = "Scrivi il primo giorno dell'ultimo ciclo, per esempio 21/11/2026.";
const AMOUNT = 'Scrivi un importo, per esempio 1.280,50.';

/**
 * What I changed since the sheet opened; `null` when nothing did. The rest is
 * not sent: my partner may have saved another value meanwhile, on their phone.
 */
export function changed<T extends object>(shown: T, now: T): Partial<T> | null {
  const out: Partial<T> = {};
  for (const k of Object.keys(now) as (keyof T)[]) if (now[k] !== shown[k]) out[k] = now[k];
  return Object.keys(out).length ? out : null;
}

/** The name and « Quando » of a project, whose label and day always go together. */
export function projectPatch(
  f: { title: string; quando: string },
  shown: Pick<LifeProjectDTO, 'title' | 'targetLabel' | 'targetDate'>,
): ProjectPatch | null {
  const patch: ProjectPatch = {
    ...(f.title === shown.title ? {} : { title: f.title }),
    ...(f.quando.trim() === quandoText(shown) ? {} : targetFromQuando(f.quando)),
  };
  return Object.keys(patch).length ? patch : null;
}

/** « Insieme dal » and the city; an empty field clears it. */
export function storyInput(
  sinceText: string,
  cityText: string,
  today: string,
): FormResult<{ since: string | null; city: string | null }> {
  let since: string | null = null;
  if (sinceText.trim()) {
    since = parseDateInput(sinceText);
    if (!since || since > today) return { ok: false, error: PAST_DATE };
  }
  return { ok: true, value: { since, city: cityText.trim().slice(0, 40).trim() || null } };
}

export function cycleInput(
  startText: string,
  length: number,
  today: string,
): FormResult<CycleData> {
  const lastStart = parseDateInput(startText);
  if (!lastStart || !isValidCycle({ lastStart, length }, today))
    return { ok: false, error: CYCLE_DATE };
  return { ok: true, value: { lastStart, length } };
}

export interface FundForm {
  /** Amount to put aside now (atomic add on the server). */
  add: string;
  goal: string;
  /** Only while correcting the total by hand. */
  total: string;
  correcting: boolean;
}

/** What to send for the fund, against what the sheet opened on; `null` when nothing changed. */
export function fundPatch(
  f: FundForm,
  shown: { goalCents: number | null; savedCents: number },
): FormResult<ProjectPatch | null> {
  const patch: ProjectPatch = {};
  if (f.correcting) {
    const total = f.total.trim() ? parseEuroInput(f.total) : 0;
    if (total === null) return { ok: false, error: AMOUNT };
    if (total !== shown.savedCents) patch.savedCents = total;
  } else if (f.add.trim()) {
    const add = parseEuroInput(f.add);
    if (!add) return { ok: false, error: AMOUNT };
    patch.addCents = add;
  }
  const g = f.goal.trim();
  const goal = g ? parseEuroInput(g) : null;
  if (g && !goal) return { ok: false, error: AMOUNT };
  if (goal !== shown.goalCents) patch.goalCents = goal;
  return { ok: true, value: Object.keys(patch).length ? patch : null };
}

/** 800000 → '8.000', to edit an amount in a field. */
export function amountText(cents: number | null): string {
  return cents === null ? '' : formatEuro(cents).replace('\u00a0€', '');
}
