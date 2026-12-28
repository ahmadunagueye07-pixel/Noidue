import { describe, expect, it } from 'vitest';
import { formats, NONE } from './format';

const fr = formats('fr');
const itx = formats('it');
/** Ordinary spaces, to read the expected texts. */
const plain = (s: string) => s.replace(/[\u00A0\u202F]/g, ' ');

describe('numbers', () => {
  it('groups thousands the way each language does', () => {
    expect(plain(fr.n(8412))).toBe('8 412');
    expect(itx.n(8412)).toBe('8.412');
    expect([fr.one(8.44), itx.one(8.45), fr.one(17)]).toEqual(['8,4', '8,5', '17,0']);
  });

  it('says « 8 sur 10 », « 8 su 10 »', () => {
    expect(fr.share({ n: 8, of: 10 })).toBe('8 sur 10');
    expect(itx.share({ n: 1200, of: 3400 })).toBe('1.200 su 3.400');
  });

  it('writes a percentage, or nothing when there is nothing to measure', () => {
    expect(fr.percent({ n: 17, of: 25 })).toBe('68\u202F%');
    expect(itx.percent({ n: 17, of: 25 })).toBe('68%');
    expect(fr.percent({ n: 0, of: 0 })).toBe(NONE);
    expect(itx.percent({ n: 0, of: 12 })).toBe('0%');
  });

  it('never rounds up to « all », nor down to « none »', () => {
    expect(itx.percent({ n: 199, of: 200 })).toBe('99%');
    expect(itx.percent({ n: 1, of: 900 })).toBe('1%');
    expect(itx.percent({ n: 4999, of: 5000 }, 1)).toBe('99,9%');
    expect(itx.percent({ n: 5000, of: 5000 }, 1)).toBe('100%');
    expect(itx.percent({ n: 985, of: 1000 }, 1)).toBe('98,5%');
  });

  it('writes money from cents, on one line', () => {
    expect(fr.price(799)).toBe('7,99\u00A0€');
    expect(itx.price(120_000)).toBe('1.200,00\u00A0€');
    expect(fr.euros(0)).toBe('0\u00A0€');
    expect(plain(fr.euros(545_849))).toBe('5 458 €');
  });

  it('shows a change with its sign, and a real minus', () => {
    expect([fr.change(214), fr.change(-3)]).toEqual(['+214', '−3']);
    expect(itx.change(1200)).toBe('+1.200');
  });
});

describe('days', () => {
  it('says the first of the month as each language does', () => {
    expect(fr.day('2027-01-01')).toBe('1er janv. 2027');
    expect(itx.day('2027-01-01')).toBe('1º gen 2027');
    expect(fr.day('2027-02-14')).toBe('14 févr. 2027');
  });

  it('leaves the year out when it is the one we are in', () => {
    expect(fr.near('2026-12-28', '2026-12-27')).toBe('28 déc.');
    expect(fr.near('2027-01-10', '2026-12-27')).toBe('10 janv. 2027');
    expect(itx.near('2027-08-08', '2027-01-02')).toBe('8 ago');
  });

  it("« fino al 14 », « fino all'8 »: the article follows the number", () => {
    const last = (day: string) => itx.until(itx.near(day, '2027-01-02'));
    expect(last('2027-02-14')).toBe('fino al 14 feb');
    expect(last('2027-02-08')).toBe("fino all'8 feb");
    expect(last('2027-02-11')).toBe("fino all'11 feb");
    expect(last('2027-02-01')).toBe('fino al 1º feb');
    expect(last('2027-02-18')).toBe('fino al 18 feb');
    expect(fr.until('14 févr.')).toBe("jusqu'au 14 févr.");
    expect(itx.on('8 dic')).toBe("l'8 dic");
    expect(itx.on('9 dic')).toBe('il 9 dic');
    expect(fr.on('9 déc.')).toBe('le 9 déc.');
  });
});

describe('times, on the clocks of Rome', () => {
  const now = new Date('2026-12-27T20:42:30Z');

  it('reads 21:42 when it is 20:42 in UTC, and 22:42 in summer', () => {
    expect(fr.time(now)).toBe('21:42');
    expect(fr.time(new Date('2027-07-01T20:42:00Z'))).toBe('22:42');
    expect(fr.stamp(new Date('2026-12-26T23:05:00Z'))).toBe('27/12 · 00:05');
  });

  it('says today, yesterday, or the day', () => {
    const at = (iso: string) => new Date(iso);
    expect(fr.when(at('2026-12-27T17:12:00Z'), now)).toBe("aujourd'hui à 18:12");
    expect(itx.when(at('2026-12-27T17:12:00Z'), now)).toBe('oggi alle 18:12');
    expect(fr.when(at('2026-12-26T19:30:00Z'), now)).toBe('hier à 20:30');
    expect(itx.when(at('2026-12-26T19:30:00Z'), now)).toBe('ieri alle 20:30');
    expect(fr.when(at('2026-12-09T13:02:00Z'), now)).toBe('le 9 déc. à 14:02');
    expect(itx.when(at('2026-12-08T13:02:00Z'), now)).toBe("l'8 dic alle 14:02");
  });

  it('says since when', () => {
    const since = (iso: string) => [fr, itx].map((f) => f.since(new Date(iso), now));
    expect(since('2026-12-27T18:58:00Z')).toEqual(['depuis 19:58', 'dalle 19:58']);
    expect(since('2026-12-26T18:58:00Z')).toEqual(['depuis hier à 19:58', 'da ieri alle 19:58']);
    expect(since('2026-12-08T18:58:00Z')).toEqual(['depuis le 8 déc.', "dall'8 dic"]);
    expect(since('2025-12-09T18:58:00Z')).toEqual(['depuis le 9 déc. 2025', 'dal 9 dic 2025']);
  });
});
