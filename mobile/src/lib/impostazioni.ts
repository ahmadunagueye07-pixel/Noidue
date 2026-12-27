// Impostazioni et écrans de compte : les textes et les choix, sans React ni
// module natif (testés sous Node). Italien neutre : on ne connaît pas le genre.
import type { CoupleState } from '../api/types';
import { addDays, localDay, longItalianDate, onDay } from './dates';
import { diPartner } from './italian';

/** The evening times of the mockup (« Domanda della sera »). */
export const RITUAL_TIMES = ['20:00', '20:30', '21:00', '21:30'] as const;
/** Morning weather reminder: the server accepts 05:00–12:00. */
export const MORNING_TIMES = ['07:00', '07:30', '08:00', '08:30', '09:00'] as const;
export const DEFAULT_MORNING = '08:00';

/** A closed space waits this long for whoever left (server: CLOSED_KEEP_MS). */
const CLOSED_KEEP_DAYS = 30;

/** The base times, plus the current one when it is another, in order. */
export function timeChoices(base: readonly string[], current: string | null): string[] {
  const all = current && !base.includes(current) ? [...base, current] : [...base];
  return all.sort();
}

/** The server refuses a ritual at this time or later (couple.ts LATEST_RITUAL). */
const LATEST_RITUAL = '23:30';
const SOON_MS = 2 * 60_000;

/** Test builds only: the time in 2 minutes on the couple's clock, to try
 * tonight's question now. Null when that is 23:30 or later, or tomorrow. */
export function ritualTimeSoon(now: Date, timeZone: string): string | null {
  const today = clockOf(now, timeZone);
  const soon = clockOf(new Date(now.getTime() + SOON_MS), timeZone);
  return soon.day === today.day && soon.time < LATEST_RITUAL ? soon.time : null;
}

/** Day and `HH:MM` in `timeZone`; this phone's own clock if the zone is unknown. */
function clockOf(d: Date, timeZone: string): { day: string; time: string } {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(d);
    const v = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const day = `${v('year')}-${v('month')}-${v('day')}`;
    const time = `${v('hour')}:${v('minute')}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      return { day, time };
    }
  } catch {
    // Unknown zone, or no time zones in this phone's Intl: its own clock.
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return { day: localDay(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

export function ritualSub(fromTomorrow: boolean): string {
  return fromTomorrow ? 'Cambia da domani, per voi due' : 'La stessa ora per voi due';
}

export function ritualToast(time: string, fromTomorrow: boolean, partner: string | null): string {
  const who = partner?.trim() || 'Il tuo partner';
  return `${fromTomorrow ? 'Da domani' : 'Da stasera'} alle ${time}. ${who} riceve un avviso.`;
}

export function avvisiSub(partner: string | null): string {
  return `Solo la domanda e i gesti ${diPartner(partner)}`;
}

export function morningSub(time: string | null, notificationsOn: boolean): string {
  if (!notificationsOn) return 'Prima attiva gli avvisi';
  return time ? `Ogni mattina alle ${time}` : 'Un promemoria per dire come stai';
}

/** « Dal 7 agosto 2026 »: the day the partner joined, on this phone's calendar. */
export function togetherSince(startedAt: string | null): string | null {
  if (!startedAt) return null;
  const since = onDay('dal', longItalianDate(localDay(new Date(startedAt))));
  return since.replace('d', 'D');
}

/** The screen of the one who stays, after the partner left the space. */
export function closedCopy(closed: NonNullable<CoupleState['closed']>): {
  title: string;
  line: string;
  share: string;
} {
  const name = closed.formerMemberName || 'Il tuo partner';
  const until = longItalianDate(addDays(localDay(new Date(closed.at)), CLOSED_KEEP_DAYS));
  const again = closed.formerMemberName || 'il tuo partner';
  return {
    title: `${name} ha lasciato lo spazio`,
    line: `Le vostre risposte restano al sicuro fino ${onDay('al', until)}. Se ${again} torna con il vostro link, ripartite da dove eravate.`,
    share: `Invia il link a ${again}`,
  };
}

/** « Esci dallo spazio »: with a partner it closes and waits; alone it is erased. */
export function leaveCopy(
  withPartner: boolean,
  partner: string | null,
): { row: string; title: string; text: string; confirm: string; cancel: string } {
  if (!withPartner)
    return {
      row: 'Chiudi lo spazio',
      title: 'Chiudere lo spazio?',
      text: "Nessuno è ancora entrato: chiudiamo lo spazio e l'invito non vale più. Potrai aprirne uno nuovo quando vuoi.",
      confirm: 'Chiudi lo spazio',
      cancel: 'Annulla',
    };
  const who = partner?.trim() || 'Il tuo partner';
  return {
    row: 'Esci dallo spazio di coppia',
    title: 'Uscire dallo spazio di coppia?',
    text: `${who} riceve un avviso, senza dettagli. Le vostre risposte restano archiviate per 30 giorni: se ci ripensate, ripartite da dove eravate.`,
    confirm: 'Esci dallo spazio',
    cancel: 'Resto',
  };
}

/** « Eliminare il tuo account? »: what goes, and who is told. */
export function deleteText(withPartner: boolean, partner: string | null): string {
  if (!withPartner)
    return "Cancelliamo il tuo account e il tuo spazio di coppia: l'invito non varrà più.";
  const who = partner?.trim() || 'Il tuo partner';
  return `Cancelliamo il tuo account e i dati della coppia: risposte, meteo e progetti. ${who} riceve un avviso e il vostro spazio si chiude.`;
}

/** The link sent back to whoever left (« Invia il link a Marco »). */
export function comeBackMessage(name: string | null, url: string): string {
  const n = name?.trim();
  return `Ciao${n ? ` ${n}` : ''}! Il nostro spazio su Noidue ti aspetta ancora: se vuoi tornare, entra da qui.\n${url}`;
}

/** « Ricomincia da capo »: the closed space goes, for good. */
export function startOverText(name: string | null): string {
  return `Cancelliamo per sempre lo spazio con ${name?.trim() || 'il tuo partner'} e le vostre risposte. Poi potrai aprirne uno nuovo.`;
}

/** « Account eliminato »: what was erased, and who was told. */
export function deletedLine(hadPartner: boolean, partner: string | null): string {
  if (!hadPartner) return 'Abbiamo cancellato il tuo account e il tuo spazio di coppia.';
  const who = partner?.trim() || 'Il tuo partner';
  return `Abbiamo cancellato il tuo account e i dati della coppia: risposte, meteo e progetti. ${who} ha ricevuto un avviso.`;
}

/** Same name as the server's `content-disposition`. */
export function exportFileName(exportedAt: string): string {
  return `noidue-${exportedAt.slice(0, 10)}.json`;
}

// ── Foto del profilo ───────────────────────────────────────────────────────

/** The link under the names, on the couple card. */
export function photoLink(hasPhoto: boolean): string {
  return hasPhoto ? 'Cambia la tua foto' : 'Aggiungi la tua foto';
}

/**
 * Who sees my photo, and where the partner's is chosen: each person picks
 * their own, on their own phone.
 */
export function photoWho(partnerName: string | null): { seen: string; other: string | null } {
  const p = partnerName?.trim();
  if (!p) return { seen: 'La vedrà solo chi entra con te nello spazio di coppia.', other: null };
  return { seen: `La vede solo ${p}.`, other: `La foto di ${p} si sceglie dal suo telefono.` };
}

export function photoToast(what: 'set' | 'removed'): string {
  return what === 'set' ? 'Foto aggiornata.' : 'Foto rimossa.';
}
