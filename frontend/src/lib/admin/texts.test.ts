import { describe, expect, it } from 'vitest';
import { T, type Texts } from './texts';

type Leaf = [path: string, fr: string, it: string];

/** Every text of the two languages, side by side; those with a number, for 0, 1 and 1 200. */
function leaves(fr: unknown, it: unknown, path = ''): Leaf[] {
  if (typeof fr === 'string') return [[path, fr, String(it)]];
  if (typeof fr === 'function' && typeof it === 'function')
    return [0, 1, 1200].map((n) => [`${path}(${n})`, String(fr(n, n, n)), String(it(n, n, n))]);
  return Object.entries(fr as object).flatMap(([key, value]) =>
    leaves(value, (it as Record<string, unknown>)[key], path ? `${path}.${key}` : key),
  );
}
const all = leaves(T.fr, T.it);

/** The same word in the two languages. */
const SAME = /^(premium|sup\.info|notify\.mail)$/;

describe('the texts of the administration', () => {
  it('have the same keys in both languages', () => {
    const keys = (o: object): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === 'object' && v ? keys(v).map((x) => `${k}.${x}`) : [k],
      );
    expect(keys(T.it)).toEqual(keys(T.fr));
    expect(all.length).toBeGreaterThan(150);
  });

  it('are all translated', () => {
    const forgotten = all.filter(([path, fr, it]) => fr === it && !SAME.test(path));
    expect(forgotten).toEqual([]);
  });

  it('have no hole, no exclamation mark, and no line that could start with « : »', () => {
    for (const [path, ...texts] of all)
      for (const text of texts) {
        expect(text.trim(), path).not.toBe('');
        expect(text, path).not.toMatch(/\b(undefined|null|NaN)\b|\[object|!/);
        // The space before « : » and « ? » must hold.
        expect(text, path).not.toMatch(/ [:?»]|« /);
      }
  });

  it('agree with their number', () => {
    const say = (key: (t: Texts) => string) => [key(T.fr), key(T.it)];
    expect(say((t) => t.couples(1))).toEqual(['1 couple', '1 coppia']);
    expect(say((t) => t.couples(2))).toEqual(['2 couples', '2 coppie']);
    expect(say((t) => t.couples(0))).toEqual(['0 couple', '0 coppie']);
    expect(say((t) => t.sup.open(1))).toEqual(['1 alerte ouverte', '1 avviso aperto']);
    expect(say((t) => t.sup.open(3))).toEqual(['3 alertes ouvertes', '3 avvisi aperti']);
    expect(say((t) => t.sup.degraded(2))).toEqual(['2 services dégradés', '2 servizi degradati']);
    expect(say((t) => t.codes.create(1))).toEqual(['Créer 1 code', 'Crea 1 codice']);
    expect(say((t) => t.codes.create(5))).toEqual(['Créer 5 codes', 'Crea 5 codici']);
    expect(say((t) => t.codes.made(1))).toEqual(['1 code créé.', '1 codice creato.']);
    expect(say((t) => t.months(1))).toEqual(['1 mois', '1 mese']);
  });
});
