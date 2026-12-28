// Une seule échelle de texte pour toute l'app : ces règles la gardent lisible,
// et empêchent qu'un écran réécrive ses propres tailles.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { font, initial, type } from './type';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.') && !f.startsWith('theme'))
  .map((name) => ({ name, code: readFileSync(`${SRC}/${name}`, 'utf8') }));

const styles = Object.entries(type);
const serif = styles.filter(([, s]) => s.fontFamily.startsWith('Cormorant'));

describe('the text scale', () => {
  it('has nothing smaller than 13, and Cormorant only where it can be read', () => {
    expect(styles.filter(([, s]) => s.fontSize < 13).map(([k]) => k)).toEqual([]);
    // Its small letters are a third shorter than those of Nunito.
    expect(serif.filter(([, s]) => s.fontSize < 21).map(([k]) => k)).toEqual([]);
  });

  it('gives a sentence 15 at least, and the air to be read', () => {
    for (const k of ['lead', 'body', 'text'] as const) {
      expect(type[k].fontSize).toBeGreaterThanOrEqual(15);
      expect(type[k].lineHeight / type[k].fontSize).toBeGreaterThanOrEqual(1.38);
    }
  });

  it('sets the figures of every title on the line: « 1 » is not an « I »', () => {
    expect(serif.length).toBeGreaterThan(6);
    for (const [k, s] of serif)
      expect([k, 'fontVariant' in s && s.fontVariant]).toEqual([k, ['lining-nums']]);
  });

  it('never cuts an accent: the line is taller than the letters', () => {
    for (const [k, s] of styles)
      if ('lineHeight' in s) expect([k, s.lineHeight / s.fontSize >= 1.09]).toEqual([k, true]);
  });

  it('sizes the letter of a face to its round', () => {
    expect(initial(28).fontSize).toBe(15);
    expect(initial(84).fontSize).toBe(45);
    expect(initial(32).fontFamily).toBe(font.initial);
  });
});

describe('the screens', () => {
  const written = (pattern: RegExp) =>
    sources.flatMap((f) => (f.code.match(pattern) ?? []).map((m) => `${f.name}: ${m}`));

  it('take their sizes from the scale, never write their own', () => {
    expect(sources.length).toBeGreaterThan(100);
    expect(written(/\b(fontSize|lineHeight|letterSpacing|textTransform)\s*:[^,;\n]*/g)).toEqual([]);
  });

  it('take their fonts from the scale too', () => {
    expect(written(/['"](Nunito|CormorantGaramond)_\w+/g)).toEqual([]);
  });
});
