import { describe, expect, it } from 'vitest';
import type { AlbumEntryDTO, MemoryDTO } from '../api/types';
import {
  dailyLine,
  dailyStatus,
  dayLabel,
  durationText,
  entryKey,
  entryLabel,
  entryLine,
  entryTitle,
  GARDEN_MAX,
  gardenNote,
  memoryLine,
  monthYear,
  noteWhen,
  projectTiles,
  whoLine,
} from './ricordi';

const memory = (over: Partial<MemoryDTO> = {}): MemoryDTO => ({
  id: 'm1',
  kind: 'PHOTO',
  day: '2025-08-14',
  daily: false,
  title: 'Il primo caffè',
  place: 'Firenze',
  caption: null,
  projectId: null,
  mine: true,
  time: '18:47',
  createdAt: '2025-08-14T16:47:00.000Z',
  media: {
    kind: 'PHOTO',
    mime: 'image/jpeg',
    url: 'u',
    thumbUrl: 't',
    width: 2048,
    height: 1536,
    durationMs: null,
  },
  ...over,
});

const TODAY = '2026-12-20';

describe('dates des souvenirs', () => {
  it('mois et année, en italien', () => {
    expect(monthYear('2025-08-14')).toBe('agosto 2025');
    expect(monthYear('2026-01-01')).toBe('gennaio 2026');
  });

  it('sous un souvenir : le lieu et le mois, sinon la date entière', () => {
    expect(memoryLine({ place: 'Firenze', day: '2025-08-14' })).toBe('Firenze, agosto 2025');
    expect(memoryLine({ place: null, day: '2025-08-14' })).toBe('14 agosto 2025');
  });

  it("le jour, avec l'année seulement si ce n'est pas cette année", () => {
    expect(dayLabel('2026-12-12', TODAY)).toBe('12 dicembre');
    expect(dayLabel('2025-12-12', TODAY)).toBe('12 dicembre 2025');
    expect(dailyLine('2026-12-12', TODAY)).toBe('12 dicembre, di tutti e due');
  });
});

describe('foto del giorno', () => {
  it('0, 1 ou 2 photos', () => {
    expect(dailyStatus({ mine: null, partner: null }).label).toBe('0 di 2');
    expect(dailyStatus({ mine: null, partner: memory() })).toEqual({
      label: '1 di 2',
      note: 'Quando ci siete tutti e due, finisce nei vostri ricordi.',
      both: false,
    });
    expect(dailyStatus({ mine: memory(), partner: memory({ mine: false }) })).toEqual({
      label: 'Salvata nei ricordi',
      note: 'Finita nei vostri ricordi, con la data di oggi.',
      both: true,
    });
  });

  it('qui et à quelle heure', () => {
    expect(whoLine({ mine: false, time: '18:47' }, 'Marco')).toBe('Marco · 18:47');
    expect(whoLine({ mine: true, time: '19:02' }, 'Marco')).toBe('Tu · 19:02');
  });
});

describe("entrées de l'album", () => {
  const single: AlbumEntryDTO = { type: 'memory', memory: memory() };
  const pair: AlbumEntryDTO = {
    type: 'daily',
    day: '2026-12-12',
    photos: [memory({ id: 'a', daily: true }), memory({ id: 'b', daily: true, mine: false })],
  };
  const lone: AlbumEntryDTO = {
    type: 'memory',
    memory: memory({ id: 'c', daily: true, title: null, place: null, day: '2026-12-01' }),
  };

  it('titre, ligne et clé', () => {
    expect(entryTitle(single)).toBe('Il primo caffè');
    expect(entryLine(single, TODAY)).toBe('Firenze, agosto 2025');
    expect(entryKey(single)).toBe('m1');
    expect(entryTitle(pair)).toBe('Foto del giorno');
    expect(entryLine(pair, TODAY)).toBe('12 dicembre, di tutti e due');
    expect(entryKey(pair)).toBe('daily:2026-12-12');
    expect(entryTitle(lone)).toBe('Foto del giorno');
    expect(entryLine(lone, TODAY)).toBe('1 dicembre');
  });

  it('ce que lit le lecteur d’écran', () => {
    expect(entryLabel(single, TODAY)).toBe('Il primo caffè. Firenze, agosto 2025');
    const video: AlbumEntryDTO = { type: 'memory', memory: memory({ kind: 'VIDEO' }) };
    expect(entryLabel(video, TODAY)).toBe('Video. Il primo caffè. Firenze, agosto 2025');
  });
});

describe('durationText et projectTiles', () => {
  it('durée des vidéos', () => {
    expect(durationText(42_000)).toBe('0:42');
    expect(durationText(61_000)).toBe('1:01');
    expect(durationText(60_400)).toBe('1:00');
    expect(durationText(null)).toBeNull();
    expect(durationText(0)).toBeNull();
  });

  it('trois vignettes au plus, et combien il en reste', () => {
    expect(projectTiles(undefined)).toEqual({ photos: [], more: 0 });
    const photo = (id: string) => ({ id, title: null, kind: 'PHOTO' as const, thumbUrl: id });
    expect(projectTiles({ count: 2, photos: [photo('a'), photo('b')] })).toEqual({
      photos: [photo('a'), photo('b')],
      more: 0,
    });
    expect(projectTiles({ count: 7, photos: [photo('a'), photo('b'), photo('c')] }).more).toBe(4);
  });
});

describe('gardenNote', () => {
  it('one clean line, or nothing to keep', () => {
    expect(gardenNote('  Regalo:\n la stampa  di Lisbona ')).toEqual({
      ok: true,
      value: 'Regalo: la stampa di Lisbona',
    });
    expect(gardenNote(' \n ')).toEqual({ ok: true, value: null });
  });

  it('280 characters at most, as on the server', () => {
    expect(gardenNote('a'.repeat(GARDEN_MAX)).ok).toBe(true);
    expect(gardenNote('a'.repeat(GARDEN_MAX + 1))).toEqual({
      ok: false,
      error: 'Al massimo 280 caratteri.',
    });
  });
});

describe('noteWhen', () => {
  // Local times: the phone's clock decides « oggi » and « ieri ».
  const now = new Date(2026, 11, 20, 18, 47, 30);
  const at = (d: Date) => d.toISOString();

  it('« Adesso » for the note just written', () => {
    expect(noteWhen(at(new Date(2026, 11, 20, 18, 47, 0)), now)).toBe('Adesso');
  });

  it('earlier today with the time, yesterday as « Ieri »', () => {
    expect(noteWhen(at(new Date(2026, 11, 20, 9, 5)), now)).toBe('Oggi, 09:05');
    expect(noteWhen(at(new Date(2026, 11, 19, 23, 59)), now)).toBe('Ieri');
  });

  it('older: the date, with the year when it is not this one', () => {
    expect(noteWhen(at(new Date(2026, 11, 3, 10, 0)), now)).toBe('3 dicembre');
    expect(noteWhen(at(new Date(2025, 10, 28, 10, 0)), now)).toBe('28 novembre 2025');
  });

  it('a broken date says nothing', () => {
    expect(noteWhen('not a date', now)).toBe('');
  });
});
