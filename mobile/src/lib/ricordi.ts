// Ce que les cartes des souvenirs écrivent : dates, légendes, état de la
// photo du jour, vignettes des projets. Fonctions pures, testées.
import type { AlbumEntryDTO, MemoriesDTO, MemoryDTO, ProjectPhotosDTO } from '../api/types';
import { MESI, addDays, localDay, longItalianDate } from './dates';
import { cleanLine } from './media-rules';
import type { FormResult } from './noi-forms';

const year = (day: string) => day.slice(0, 4);
const month = (day: string) => MESI[Number(day.slice(5, 7)) - 1] ?? '';
const dayOfMonth = (day: string) => Number(day.slice(8, 10));

/** '2025-08-14' → 'agosto 2025'. */
export function monthYear(day: string): string {
  return `${month(day)} ${year(day)}`;
}

/** Under a memory: « Firenze, agosto 2025 », or the whole date without a place. */
export function memoryLine(m: Pick<MemoryDTO, 'place' | 'day'>): string {
  return m.place ? `${m.place}, ${monthYear(m.day)}` : longItalianDate(m.day);
}

/** '2026-12-12' → '12 dicembre' this year, '12 dicembre 2025' before. */
export function dayLabel(day: string, today: string): string {
  const base = `${dayOfMonth(day)} ${month(day)}`;
  return year(day) === year(today) ? base : `${base} ${year(day)}`;
}

/** Under the two photos of a day: « 12 dicembre, di tutti e due ». */
export function dailyLine(day: string, today: string): string {
  return `${dayLabel(day, today)}, di tutti e due`;
}

export interface DailyStatus {
  label: string;
  note: string;
  both: boolean;
}

/** « Foto del giorno »: how many of the two photos are there, and what happens next. */
export function dailyStatus(daily: MemoriesDTO['daily']): DailyStatus {
  const n = (daily.mine ? 1 : 0) + (daily.partner ? 1 : 0);
  if (n === 2)
    return {
      label: 'Salvata nei ricordi',
      note: 'Finita nei vostri ricordi, con la data di oggi.',
      both: true,
    };
  return {
    label: `${n} di 2`,
    note: 'Quando ci siete tutti e due, finisce nei vostri ricordi.',
    both: false,
  };
}

/** « Marco · 18:47 », « Tu · 18:47 ». */
export function whoLine(m: Pick<MemoryDTO, 'mine' | 'time'>, partnerName: string): string {
  return `${m.mine ? 'Tu' : partnerName} · ${m.time}`;
}

export function entryKey(e: AlbumEntryDTO): string {
  return e.type === 'memory' ? e.memory.id : `daily:${e.day}`;
}

export function entryTitle(e: AlbumEntryDTO): string {
  return e.type === 'memory' ? (e.memory.title ?? 'Foto del giorno') : 'Foto del giorno';
}

export function entryLine(e: AlbumEntryDTO, today: string): string {
  if (e.type === 'daily') return dailyLine(e.day, today);
  return e.memory.daily ? dayLabel(e.memory.day, today) : memoryLine(e.memory);
}

/** What a screen reader says for an entry of the album. */
export function entryLabel(e: AlbumEntryDTO, today: string): string {
  const video = e.type === 'memory' && e.memory.kind === 'VIDEO' ? 'Video. ' : '';
  return `${video}${entryTitle(e)}. ${entryLine(e, today)}`;
}

/** 42 000 ms → '0:42'; 61 000 → '1:01'. */
export function durationText(ms: number | null): string | null {
  if (ms == null || !(ms > 0)) return null;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export interface ProjectTiles {
  photos: ProjectPhotosDTO['photos'];
  /** Memories of the project beyond the three shown (0: none). */
  more: number;
}

/** The project's strip: the three latest photos, and how many more there are. */
export function projectTiles(p: ProjectPhotosDTO | undefined): ProjectTiles {
  if (!p) return { photos: [], more: 0 };
  const photos = p.photos.slice(0, 3);
  return { photos, more: Math.max(0, p.count - photos.length) };
}

// ── Giardino segreto ───────────────────────────────────────────────────────

/** Same limit as the server: one line, 280 characters. */
export const GARDEN_MAX = 280;

/** A note as typed: null when there is nothing to keep (the button stays dim). */
export function gardenNote(text: string): FormResult<string | null> {
  const note = cleanLine(text);
  if (note.length > GARDEN_MAX) return { ok: false, error: `Al massimo ${GARDEN_MAX} caratteri.` };
  return { ok: true, value: note || null };
}

/** Under a note, on the phone's clock: « Adesso », « Oggi, 18:47 », « Ieri », « 3 dicembre ». */
export function noteWhen(createdAt: string, now: Date): string {
  const at = new Date(createdAt);
  if (Number.isNaN(at.getTime())) return '';
  const ago = now.getTime() - at.getTime();
  if (ago < 60_000) return 'Adesso';
  const day = localDay(at);
  const today = localDay(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (day === today) return `Oggi, ${pad(at.getHours())}:${pad(at.getMinutes())}`;
  if (day === addDays(today, -1)) return 'Ieri';
  return dayLabel(day, today);
}
