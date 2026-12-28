// Flamme (« on est là tous les deux ») et série (« on a répondu tous les deux »).
// Pure : calculée à partir des DayRecord, jamais stockée.
import { addDays, previousDay, weekStart } from './day';
import type { EveningDTO, FlameDTO } from './types';

export interface DayRecordLike {
  day: string;
  presentUserIds: string[];
  answeredUserIds: string[];
}

function run(
  byDay: Map<string, DayRecordLike>,
  from: string,
  ok: (r: DayRecordLike) => boolean,
): number {
  let n = 0;
  for (let d = from; ; d = previousDay(d)) {
    const r = byDay.get(d);
    if (!r || !ok(r)) return n;
    n++;
  }
}

export function computeFlame(
  records: DayRecordLike[],
  today: string,
  members: [string, string],
): FlameDTO {
  const byDay = new Map(records.map((r) => [r.day, r]));
  const bothIn = (ids: string[]) => members.every((m) => ids.includes(m));
  const present = (r: DayRecordLike) => bothIn(r.presentUserIds);
  const answered = (r: DayRecordLike) => bothIn(r.answeredUserIds);
  const todayRec = byDay.get(today);
  const todayDone = !!todayRec && present(todayRec);
  const todayAnswered = !!todayRec && answered(todayRec);
  return {
    days: run(byDay, todayDone ? today : previousDay(today), present),
    streak: run(byDay, todayAnswered ? today : previousDay(today), answered),
    todayDone,
    atRisk: !todayDone,
    mePresent: !!todayRec?.presentUserIds.includes(members[0]),
    partnerPresent: !!todayRec?.presentUserIds.includes(members[1]),
  };
}

/** The week of `today`, Monday first: who answered, evening by evening. */
export function weekEvenings(
  records: DayRecordLike[],
  today: string,
  [me, partnerId]: [string, string],
): EveningDTO[] {
  const monday = weekStart(today);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i);
    const answered = records.find((r) => r.day === day)?.answeredUserIds ?? [];
    const mine = answered.includes(me);
    const partner = answered.includes(partnerId);
    return { day, both: mine && partner, mine, partner };
  });
}

/** Monday of last week, when its heart has at least one thread. */
export function lastWeekHeart(
  records: DayRecordLike[],
  today: string,
  members: [string, string],
): string | null {
  const monday = weekStart(today);
  const last = addDays(monday, -7);
  const woven = records.some(
    (r) => r.day >= last && r.day < monday && members.some((m) => r.answeredUserIds.includes(m)),
  );
  return woven ? last : null;
}
