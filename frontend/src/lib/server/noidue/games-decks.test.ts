import { describe, expect, it } from 'vitest';
import { drawItems, itemsOf, POOLS, readDeck, RULES, type Pools } from './games-decks';
import { GAMES } from './games-content';

const names = Object.keys(RULES) as (keyof Pools)[];
const all = names.flatMap((n) => POOLS[n].map((i) => ({ game: n, item: i })));
const textsOf = (item: object): string[] =>
  Object.entries(item).flatMap(([k, v]) =>
    k === 'id' || typeof v === 'number' ? [] : Array.isArray(v) ? (v as string[]) : [v as string],
  );

describe('the content of the games', () => {
  it('every game of the catalogue can be played', () => {
    expect(names.slice().sort()).toEqual(GAMES.map((g) => g.id).sort());
  });

  it('at least three games without seeing anything twice', () => {
    for (const n of names) expect(POOLS[n].length, n).toBeGreaterThanOrEqual(RULES[n]!.rounds * 3);
  });

  it('ids are unique and, once published, never leave', () => {
    const ids = all.map((x) => x.item.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Past games point to them: only ever add to the end of a list.
    const last = Object.fromEntries(names.map((n) => [n, POOLS[n].at(-1)!.id]));
    expect(last).toEqual({
      quanto: 'q40',
      scegli: 's50',
      casa: 'c15',
      disegna: 'd12',
      verita: 'v10',
      complimento: 'k14',
      parole: 'p10',
      desideri: 'w08',
      ricordi: 'r28',
      sfida: 't18',
    });
    for (const n of names)
      POOLS[n].forEach((i, k) => expect(i.id.slice(1)).toBe(String(k + 1).padStart(2, '0')));
  });

  it('nothing is empty, repeated, or too long for a phone', () => {
    const seen = new Set<string>();
    for (const { game, item } of all) {
      const texts = textsOf(item);
      for (const t of texts) {
        expect(t.trim(), item.id).toBe(t);
        expect(t.length, `${item.id}: ${t}`).toBeGreaterThan(1);
        expect(t.length, `${item.id}: ${t}`).toBeLessThanOrEqual(110);
      }
      const key = `${game}:${texts.join('|')}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
  });

  it('Quanto mi conosci: four different answers, and the partner by name', () => {
    for (const q of POOLS.quanto) {
      expect(new Set(q.opts).size, q.id).toBe(4);
      expect(q.io, q.id).not.toContain('{nome}');
      expect(q.tu, q.id).toContain('{nome}');
    }
  });

  it('Casa dei sogni: three choices a room', () => {
    for (const r of POOLS.casa) expect(new Set(r.opts).size, r.id).toBe(3);
  });

  it('typographic quotes, straight apostrophes, no exclamation marks', () => {
    for (const { item } of all)
      for (const t of textsOf(item)) expect(t, item.id).not.toMatch(/["“”’!]/);
  });

  it('speaks to every couple: no word that supposes a man or a woman', () => {
    const gendered =
      /\b(lui|lei|marito|moglie|fidanzat[oa]|sposat[oaie]|stanc[oa]|content[oa]|pront[oa]|innamorat[oaie]|felic[ei] insieme|stat[ie] bene|da piccol[oa]|da bambin[oa]|sol[oai] voi)\b/i;
    for (const { item } of all)
      for (const t of textsOf(item)) expect(t, item.id).not.toMatch(gendered);
  });
});

describe('drawing a game', () => {
  it('draws the right number, without doubles', () => {
    for (const n of names) {
      const d = drawItems(n, [], 'c1');
      expect(new Set(d).size, n).toBe(RULES[n]!.rounds);
      expect(itemsOf(n, { items: d }), n).toHaveLength(RULES[n]!.rounds);
    }
  });

  it('nothing comes back before everything was seen', () => {
    const past: string[][] = [];
    for (let i = 0; i < 5; i++) past.push(drawItems('scegli', past, `c1:${i}`));
    expect(new Set(past.flat()).size).toBe(50);
    // Sixth game: everything was seen once, it starts again without doubles.
    expect(new Set(drawItems('scegli', past, 'c1:5')).size).toBe(10);
  });

  it('two couples do not get the same cards in the same order', () => {
    expect(drawItems('scegli', [], 'c1')).not.toEqual(drawItems('scegli', [], 'c2'));
    expect(drawItems('scegli', [], 'c1')).toEqual(drawItems('scegli', [], 'c1'));
  });

  it('the rooms of the house stay in order', () => {
    const d = drawItems('casa', [], 'c1');
    expect(d).toEqual([...d].sort());
  });

  it('an unknown card or a broken deck is not played', () => {
    expect(itemsOf('scegli', { items: ['s01', 's99'] })).toBeNull();
    expect(itemsOf('nope', { items: ['s01'] })).toBeNull();
    expect(readDeck(null)).toBeNull();
    expect(readDeck({ items: [] })).toBeNull();
    expect(readDeck({ items: [1] })).toBeNull();
    expect(readDeck({ items: ['q01'], first: 'u1' })).toEqual({ items: ['q01'], first: 'u1' });
  });
});
