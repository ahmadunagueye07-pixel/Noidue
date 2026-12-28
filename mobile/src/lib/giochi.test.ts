import { describe, expect, it } from 'vitest';
import type { GiochiDTO, PartitaState } from '../api/types';
import {
  FILTERS,
  gameMeta,
  gamesFor,
  gridTitle,
  heroFor,
  isLocked,
  partitaBadge,
  partitaLine,
  premiumLine,
  sfidaView,
  underWay,
} from './giochi';

const game = (id: string, tags: string[], premium = false) => ({
  id,
  name: id,
  icon: 'house',
  tint: 'rose' as const,
  min: 10,
  tags,
  premium,
  rule: premium ? null : 'regola',
});

function giochi(p: Partial<GiochiDTO> = {}): GiochiDTO {
  return {
    day: '2026-12-16',
    premium: false,
    premiumUntil: null,
    firstTime: false,
    playedToday: [],
    hasCasaProject: false,
    games: [
      game('quanto', ['Divertenti', 'Profondi']),
      game('verita', ['Divertenti']),
      game('casa', ['Profondi', 'Dolci']),
      game('ricordi', ['Dolci', 'Profondi']),
      game('desideri', ['Torridi'], true),
    ],
    partite: [],
    ultime: {},
    sfida: {
      title: 'Tre cene senza telefono',
      text: '…',
      week: '2026-12-14',
      unit: 'SERA',
      days: [],
      target: 3,
    },
    ...p,
  };
}

const partita = (gameId: string, state: PartitaState, partnerSealed = false) => ({
  id: `p-${gameId}`,
  gameId,
  state,
  partnerSealed,
});

describe('Premium opened by a code', () => {
  it('says for whom, and its last day', () => {
    expect(premiumLine('2027-03-27')).toBe('Premium è aperto per voi due fino al 27 marzo 2027.');
    expect(premiumLine('2027-02-08')).toBe(
      "Premium è aperto per voi due fino all'8 febbraio 2027.",
    );
  });
});

describe('« Stasera vi consigliamo »', () => {
  it('the very first game: Quanto mi conosci (maquette « premier jour »)', () => {
    const h = heroFor(giochi({ firstTime: true, hasCasaProject: true }), 'Tutti')!;
    expect(h).toMatchObject({ label: 'Il vostro primo gioco', cta: 'Giocate ora' });
    expect(h.game.id).toBe('quanto');
  });

  it('with a Casa project, Casa dei sogni first (maquette « tous »), until it is played', () => {
    const h = heroFor(giochi({ hasCasaProject: true }), 'Tutti')!;
    expect(h).toMatchObject({
      label: 'Stasera vi consigliamo',
      line: 'Collegato al vostro progetto Casa',
    });
    expect(h.game.id).toBe('casa');
    const ultime = { casa: { id: 'x', day: '2026-12-10' } };
    const week = [14, 15, 16, 17].map(
      (d) => heroFor(giochi({ hasCasaProject: true, ultime, day: `2026-12-${d}` }), 'Tutti')!,
    );
    expect(new Set(week.map((x) => x.game.id)).size).toBe(4);
  });

  it('another one every day, never a Torrido unless asked for', () => {
    const month = Array.from({ length: 28 }, (_, i) =>
      heroFor(giochi({ day: `2026-02-${String(i + 1).padStart(2, '0')}` }), 'Tutti'),
    ).map((h) => h!.game.id);
    expect(new Set(month)).toEqual(new Set(['quanto', 'verita', 'casa', 'ricordi']));
    for (let i = 1; i < month.length; i++) expect(month[i]).not.toBe(month[i - 1]);
  });

  it('not a game played today or under way, unless nothing else is left', () => {
    const v = giochi({ playedToday: ['quanto', 'verita'], partite: [partita('casa', 'WAIT')] });
    expect(heroFor(v, 'Tutti')!.game.id).toBe('ricordi');
    const all = giochi({ playedToday: ['quanto', 'verita', 'casa', 'ricordi'] });
    expect(heroFor(all, 'Tutti')).not.toBeNull();
  });

  it('one mood at a time; the Torridi stay veiled without Premium', () => {
    expect(['casa', 'ricordi']).toContain(heroFor(giochi(), 'Dolci')!.game.id);
    expect(heroFor(giochi(), 'Torridi')).toMatchObject({ cta: 'Scoprite Premium' });
    expect(heroFor(giochi({ premium: true }), 'Torridi')!.cta).toBe('Giocate ora');
  });

  it('no game at all: nothing to suggest, and nothing breaks', () => {
    expect(heroFor(giochi({ games: [] }), 'Tutti')).toBeNull();
    expect(heroFor(giochi({ games: [game('quanto', ['Divertenti'])] }), 'Dolci')).toBeNull();
  });

  it('every game has a line of its own, even one this app does not know', () => {
    const v = giochi({ games: [game('nuovo', ['Dolci'])] });
    expect(heroFor(v, 'Tutti')!.line).toBe('Per voi due, stasera');
  });
});

describe('the games on screen', () => {
  it('a card says how long: « 2 · 5 min » read as a sum', () => {
    expect(gameMeta(game('quanto', []))).toBe('10 min');
  });

  it('the grid has a title that follows the mood', () => {
    expect(FILTERS.map(gridTitle)).toEqual([
      'Tutti i giochi',
      'I giochi dolci',
      'I giochi divertenti',
      'I giochi profondi',
      'I giochi torridi',
    ]);
  });

  it('filters keep the games of that mood, Torridi never empty', () => {
    expect(gamesFor(giochi(), 'Dolci').map((g) => g.id)).toEqual(['casa', 'ricordi']);
    expect(gamesFor(giochi(), 'Torridi').map((g) => g.id)).toEqual(['desideri']);
    expect(gamesFor(giochi(), 'Tutti')).toHaveLength(5);
    expect(isLocked(giochi().games[4]!, false)).toBe(true);
    expect(isLocked(giochi().games[4]!, true)).toBe(false);
  });

  it('a game under way says whose turn it is', () => {
    const v = giochi({ partite: [partita('casa', 'PLAY', true), partita('verita', 'WAIT')] });
    expect(underWay(v, 'casa')!.id).toBe('p-casa');
    expect(underWay(v, 'quanto')).toBeUndefined();
    const line = (s: PartitaState, sealed = false) => partitaLine(partita('x', s, sealed), 'Marco');
    expect(line('PLAY', true)).toBe('Marco ha già giocato: tocca a te.');
    expect(line('PLAY')).toBe('Partita iniziata: tocca a te.');
    expect(line('GUESS')).toBe('Manca solo la tua scelta.');
    expect(line('WAIT')).toBe('La tua parte è pronta: aspettiamo Marco.');
    expect(line('OPEN')).toBe('Le vostre due parti sono pronte: ora si scopre.');
  });

  it('the same in two words, on the card of the game', () => {
    const badge = (s: PartitaState) => partitaBadge(partita('x', s));
    expect(['PLAY', 'GUESS', 'OPEN', 'WAIT'].map((s) => badge(s as PartitaState))).toEqual([
      'Tocca a te',
      'Tocca a te',
      'Da scoprire',
      'In attesa',
    ]);
  });
});

describe('sfida della settimana', () => {
  const sfida = (days: string[], unit: 'SERA' | 'MATTINA' | 'GIORNO' = 'SERA') =>
    sfidaView(giochi({ sfida: { ...giochi().sfida, days, unit } }));

  it('maquette : 1 sera su 3 · la prima, martedì', () => {
    expect(sfida(['2026-12-15'])).toMatchObject({
      segs: [true, false, false],
      line: '1\u00a0sera\u00a0su\u00a03 · la prima, martedì',
      mark: 'Fatto stasera, insieme',
    });
  });

  it('tonight already ticked, then the challenge won', () => {
    expect(sfida(['2026-12-15', '2026-12-16'])).toMatchObject({
      line: '2\u00a0sere\u00a0su\u00a03 · anche stasera',
      mark: null,
      won: false,
    });
    expect(sfida(['2026-12-14', '2026-12-15', '2026-12-16'])).toMatchObject({
      line: '3\u00a0sere\u00a0su\u00a03',
      mark: null,
      won: true,
    });
  });

  it('nothing yet: just the count (the card already says « Fino a domenica »)', () => {
    expect(sfida([]).line).toBe('0\u00a0sere\u00a0su\u00a03');
  });

  it('three breakfasts are mornings, three walks are days', () => {
    expect(sfida(['2026-12-15'], 'MATTINA')).toMatchObject({
      line: '1\u00a0mattina\u00a0su\u00a03 · la prima, martedì',
      mark: 'Fatto stamattina, insieme',
    });
    expect(sfida(['2026-12-15'], 'GIORNO')).toMatchObject({
      line: '1\u00a0giorno\u00a0su\u00a03 · il primo, martedì',
      mark: 'Fatto oggi, insieme',
    });
    expect(sfida(['2026-12-15', '2026-12-16'], 'GIORNO').line).toBe(
      '2\u00a0giorni\u00a0su\u00a03 · anche oggi',
    );
  });
});
