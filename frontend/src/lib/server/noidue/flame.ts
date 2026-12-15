// Flamme (« on est là tous les deux ») et série (« on a répondu tous les deux »).
// Pure : calculée à partir des DayRecord, jamais stockée.
import { previousDay } from './day';
import type { FlameDTO } from './types';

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
