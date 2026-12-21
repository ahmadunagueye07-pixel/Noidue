import { describe, expect, it } from 'vitest';
import type { CasaDTO, GiochiDTO } from '../api/types';
import {
  casaEnd,
  su,
  casaPhase,
  casaSeenOnOpen,
  gamesFor,
  heroFor,
  isLocked,
  sfidaView,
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
    firstTime: false,
    playedToday: [],
    hasCasaProject: true,
    games: [
      game('quanto', ['Divertenti', 'Profondi']),
      game('verita', ['Divertenti']),
      game('casa', ['Profondi', 'Dolci']),
      game('ricordi', ['Dolci', 'Profondi']),
      game('desideri', ['Torridi'], true),
    ],
    sfida: { title: 'Tre cene senza telefono', text: '…', week: '2026-12-14', days: [], target: 3 },
    ricordo: null,
    ...p,
  };
}

describe('giochi', () => {
  it('maquette « tous » : Casa dei sogni, linked to the Casa project', () => {
    expect(heroFor(giochi(), 'Tutti')).toMatchObject({
      label: 'Stasera vi consigliamo',
      line: 'Collegato al vostro progetto Casa',
      cta: 'Giocate ora',
    });
    expect(heroFor(giochi(), 'Tutti').game.id).toBe('casa');
    expect(heroFor(giochi({ hasCasaProject: false }), 'Tutti').line).toBe(
      'Per immaginare insieme la vostra casa',
    );
  });

  it('maquette « premier jour » : Quanto mi conosci', () => {
    const h = heroFor(giochi({ firstTime: true }), 'Tutti');
    expect(h).toMatchObject({
      label: 'Il vostro primo gioco',
      line: 'Il gioco giusto per cominciare',
    });
    expect(h.game.id).toBe('quanto');
  });

  it('one suggestion per mood; Torridi locked without Premium', () => {
    expect(heroFor(giochi(), 'Dolci').game.id).toBe('ricordi');
    expect(heroFor(giochi(), 'Divertenti').game.id).toBe('verita');
    expect(heroFor(giochi(), 'Torridi')).toMatchObject({ cta: 'Scoprite Premium' });
    expect(heroFor(giochi({ premium: true }), 'Torridi').cta).toBe('Giocate ora');
  });

  it('filters keep the games of that mood, Torridi never empty', () => {
    expect(gamesFor(giochi(), 'Dolci').map((g) => g.id)).toEqual(['casa', 'ricordi']);
    expect(gamesFor(giochi(), 'Torridi').map((g) => g.id)).toEqual(['desideri']);
    expect(gamesFor(giochi(), 'Tutti')).toHaveLength(5);
    expect(isLocked(giochi().games[4]!, false)).toBe(true);
    expect(isLocked(giochi().games[4]!, true)).toBe(false);
  });
});

describe('sfida della settimana', () => {
  it('maquette : 1 sera su 3 · la prima, martedì', () => {
    const v = sfidaView(giochi({ sfida: { ...giochi().sfida, days: ['2026-12-15'] } }));
    expect(v).toMatchObject({ done: 1, line: '1 sera su 3 · la prima, martedì', canMark: true });
    expect(v.segs).toEqual([true, false, false]);
  });

  it('tonight already ticked, then the challenge won', () => {
    const two = sfidaView(
      giochi({ sfida: { ...giochi().sfida, days: ['2026-12-15', '2026-12-16'] } }),
    );
    expect(two).toMatchObject({ line: '2 sere su 3 · anche stasera', canMark: false, won: false });
    const won = sfidaView(
      giochi({ sfida: { ...giochi().sfida, days: ['2026-12-14', '2026-12-15', '2026-12-16'] } }),
    );
    expect(won).toMatchObject({ done: 3, line: '3 sere su 3', canMark: false, won: true });
  });

  it('nothing yet: just the count (the card already says « Fino a domenica »)', () => {
    expect(sfidaView(giochi()).line).toBe('0 sere su 3');
  });
});

const ROUNDS = ['la cucina', 'la vista', 'la stanza in più'].map((short) => ({
  title: short,
  short,
  q: '?',
  opts: ['A', 'B', 'C'],
}));
function casa(picks: CasaDTO['picks'], finished = false): CasaDTO {
  return { id: 's', rounds: ROUNDS, picks, finished };
}
const none = { mine: null, partnerPicked: false };

describe('casa dei sogni', () => {
  it('my turn, then waiting for the partner, then both shown', () => {
    expect(casaPhase(casa([none, none, none]), 0)).toEqual({ kind: 'pick', round: 0 });
    expect(casaPhase(casa([{ mine: 1, partnerPicked: false }, none, none]), 0)).toEqual({
      kind: 'wait',
      round: 0,
    });
    expect(casaPhase(casa([{ mine: 1, partnerPicked: true, partner: 1 }, none, none]), 0)).toEqual({
      kind: 'reveal',
      round: 0,
      same: true,
    });
    expect(casaPhase(casa([{ mine: 1, partnerPicked: true, partner: 1 }, none, none]), 1)).toEqual({
      kind: 'pick',
      round: 1,
    });
  });

  it('the partner chose first: still my turn, nothing to wait for', () => {
    expect(casaPhase(casa([{ mine: null, partnerPicked: true }, none, none]), 0)).toEqual({
      kind: 'pick',
      round: 0,
    });
  });

  it('the end: where you met, and what to talk about', () => {
    const c = casa(
      [
        { mine: 1, partnerPicked: true, partner: 1 },
        { mine: 0, partnerPicked: true, partner: 2 },
        { mine: 2, partnerPicked: true, partner: 2 },
      ],
      true,
    );
    expect(casaPhase(c, 3)).toEqual({ kind: 'end' });
    expect(casaEnd(c)).toEqual({
      met: 'Vi siete incontrati sulla cucina e sulla stanza in più.',
      talk: 'Da raccontarvi a voce: la vista.',
    });
    const apart = casa(
      [0, 1, 2].map((i) => ({ mine: i, partnerPicked: true, partner: (i + 1) % 3 })),
      true,
    );
    expect(casaEnd(apart)).toEqual({
      met: 'Tre scelte diverse: tre bei temi per stasera.',
      talk: null,
    });
  });

  it('reopened: the last room both chose is shown again, the earlier ones are behind', () => {
    const c = casa([
      { mine: 1, partnerPicked: true, partner: 1 },
      { mine: 0, partnerPicked: true, partner: 2 },
      none,
    ]);
    expect(casaSeenOnOpen(c)).toBe(1);
    expect(casaPhase(c, casaSeenOnOpen(c))).toEqual({ kind: 'reveal', round: 1, same: false });
  });
});

describe('italiano', () => {
  it('su + article', () => {
    expect(su('la vista')).toBe('sulla vista');
    expect(su('il giardino')).toBe('sul giardino');
    expect(su("l'ingresso")).toBe("sull'ingresso");
    expect(su('casa')).toBe('su casa');
  });
});
