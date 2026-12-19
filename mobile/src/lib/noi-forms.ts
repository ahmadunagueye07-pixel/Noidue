// Formulaires de Noi (histoire du couple, cycle, fondo) : ce qui est tapé
// devient une valeur propre, ou un message doux — jamais NaN, jamais un 400.
import type { ProjectPatch } from '../api/couple-hooks';
import { isValidCycle, type CycleData } from './cycle';
import { parseDateInput } from './dates';
import { formatEuro, parseEuroInput } from './money';

export type FormResult<T> = { ok: true; value: T } | { ok: false; error: string };

const PAST_DATE = 'Scrivi una data passata, per esempio 14/02/2024.';
const CYCLE_DATE = "Scrivi il primo giorno dell'ultimo ciclo, per esempio 21/11/2026.";
const AMOUNT = 'Scrivi un importo, per esempio 1.280,50.';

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

/** What to send for the fund; `null` when nothing changed. */
export function fundPatch(
  f: FundForm,
  current: { goalCents: number | null; savedCents: number },
): FormResult<ProjectPatch | null> {
  const patch: ProjectPatch = {};
  if (f.correcting) {
    const total = f.total.trim() ? parseEuroInput(f.total) : 0;
    if (total === null) return { ok: false, error: AMOUNT };
    if (total !== current.savedCents) patch.savedCents = total;
  } else if (f.add.trim()) {
    const add = parseEuroInput(f.add);
    if (!add) return { ok: false, error: AMOUNT };
    patch.addCents = add;
  }
  const g = f.goal.trim();
  const goal = g ? parseEuroInput(g) : null;
  if (g && !goal) return { ok: false, error: AMOUNT };
  if (goal !== current.goalCents) patch.goalCents = goal;
  return { ok: true, value: Object.keys(patch).length ? patch : null };
}

/** 800000 → '8.000', to edit an amount in a field. */
export function amountText(cents: number | null): string {
  return cents === null ? '' : formatEuro(cents).replace('\u00a0€', '');
}
