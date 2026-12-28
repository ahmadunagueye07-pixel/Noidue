// Ce que les trois pages ont en commun.
import type { StageInfo } from '@/lib/server/noidue/admin/entry';
import type { Lang } from './alert-texts';
import { formats } from './format';
import { T } from './texts';

export interface Kpi {
  label: string;
  value: string;
  sub: string;
  /** `up` is null when nothing moved. */
  trend?: { up: boolean | null; text: string } | undefined;
}

export interface Fact {
  label: string;
  value: string;
  /** Why there is no number. */
  why?: string | undefined;
}

/** Below, a percentage means nothing: the change is said as it is. */
const ENOUGH = 100;

/** What moved in 30 days; nothing when nobody was counting then. */
export function trendOf(
  lang: Lang,
  value: number,
  before: number | null | undefined,
  percent = false,
): Kpi['trend'] {
  if (before === null || before === undefined) return undefined;
  const t = T[lang];
  const f = formats(lang);
  const change = value - before;
  if (change === 0) return { up: null, text: t.steady };
  const said =
    percent && before >= ENOUGH
      ? `${change < 0 ? '−' : '+'}${f.percent({ n: Math.abs(change), of: before }, 1)}`
      : f.change(change);
  return { up: change > 0, text: t.over30(said) };
}

const round = (n: number) => Math.round(n * 10) / 10;

/** The size of a bar, out of 100. */
export const outOf100 = (n: number, of: number): number => (of === 0 ? 0 : round((n / of) * 100));

/** One bar in several parts, out of 100: the last one takes what rounding left. */
export function stackOf(sizes: number[]): { from: number; size: number }[] {
  const last = sizes.findLastIndex((size) => size > 0);
  let end = 0;
  return sizes.map((size, i) => {
    const from = end;
    end = i === last ? 100 : round(from + size);
    return { from, size: round(end - from) };
  });
}

/** Where the numbers below come from; nothing to say on the real server. */
export function bandOf(info: StageInfo, couples: number | null, lang: Lang): string | null {
  const t = T[lang];
  if (info.trial) return t.bandTrial(couples);
  return info.stage === 'beta' ? t.band(couples) : null;
}
