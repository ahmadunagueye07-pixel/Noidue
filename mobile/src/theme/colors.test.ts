// Un texte se lit partout, allumé comme éteint : 4,5:1 au moins (WCAG AA). Rien
// ne s'éteint par transparence : à 40 %, un bouton tombait à 1,7:1.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { colors, off } from './colors';

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('the colours that carry words', () => {
  it('can be read, on every ground they are written on', () => {
    const { bordeaux, terracottaText, cream, white, ink, inkSoft, soft } = colors;
    const grounds = [cream, colors.creamWarm, white, colors.sand, colors.blush, colors.blushDeep];
    const pairs = [
      ...grounds.flatMap((on) => [
        [soft, on],
        [inkSoft, on],
        [ink, on],
        [bordeaux, on],
      ]),
      [terracottaText, cream],
      [terracottaText, white],
      [cream, terracottaText],
      [cream, bordeaux],
      [colors.rose, bordeaux],
      [colors.goldLight, bordeaux],
      [off.text, off.fill],
    ] as [string, string][];
    expect(pairs.filter(([a, b]) => contrast(a, b) < 4.5)).toEqual([]);
  });

  it('turns nothing off by making it transparent', () => {
    const src = fileURLToPath(new URL('..', import.meta.url));
    const faded = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.tsx'))
      .flatMap((f) =>
        readFileSync(`${src}/${f}`, 'utf8')
          .split('\n')
          .filter((l) => /opacity:[^,}]*\b0?\.[3-6]\d*\b/i.test(l) && !/pressed/.test(l))
          .filter((l) => !/shadowOpacity/.test(l))
          .map((l) => `${f}: ${l.trim()}`),
      );
    expect(faded).toEqual([]);
  });
});
