// L'ora della domanda della sera, e il cambio d'orario in Impostazioni.
//
// Un cambio vale « da stasera » se la domanda di stasera non è ancora uscita
// e la nuova ora non è già passata; altrimenti vale « da domani » e stasera
// resta l'ora di prima (nessuna domanda che spunta all'improvviso, nessuna
// seconda domanda nella stessa sera).
import { coupleDay, localTime } from './day';

export interface RitualClock {
  ritualTime: string;
  ritualTimePrev: string | null;
  ritualTimeChangedDay: string | null;
}

export interface RitualTimeChange {
  ritualTime: string;
  ritualTimePrev: string | null;
  ritualTimeChangedDay: string | null;
  fromTomorrow: boolean;
}

/** The time that opens the question on `day` (the couple's calendar day). */
export function effectiveRitualTime(c: RitualClock, day: string): string {
  return c.ritualTimeChangedDay === day && c.ritualTimePrev ? c.ritualTimePrev : c.ritualTime;
}

/** The question of the evening is out. */
export function isEvening(c: RitualClock & { timezone: string }, now: Date): boolean {
  return localTime(now, c.timezone) >= effectiveRitualTime(c, coupleDay(now, c.timezone));
}

/** True on the day of a change that only starts tomorrow. */
export function ritualTimeFromTomorrow(c: RitualClock, day: string): boolean {
  return effectiveRitualTime(c, day) !== c.ritualTime;
}

export function planRitualTimeChange(
  c: RitualClock & { timezone: string },
  newTime: string,
  now: Date,
): RitualTimeChange {
  const day = coupleDay(now, c.timezone);
  const t = localTime(now, c.timezone);
  const tonight = effectiveRitualTime(c, day);
  const fromTomorrow = newTime !== tonight && (t >= tonight || t >= newTime);
  return fromTomorrow
    ? { ritualTime: newTime, ritualTimePrev: tonight, ritualTimeChangedDay: day, fromTomorrow }
    : { ritualTime: newTime, ritualTimePrev: null, ritualTimeChangedDay: null, fromTomorrow };
}
