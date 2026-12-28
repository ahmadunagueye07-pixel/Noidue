// Le ton des textes de l'app, lu dans le code : ce qui ne doit jamais s'y glisser.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..');

/** The code of a file without its comments, line by line. */
function lines(file: string): string[] {
  const code = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ''))
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
  return code.split('\n');
}

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f) && !/\.(test|d)\.tsx?$/.test(f))
  .map((f) => join(SRC, f));

/** « file:line text » wherever `pattern` is found, but in the files named. */
function found(pattern: RegExp, except: string[] = []): string[] {
  return files.flatMap((f) => {
    const name = relative(SRC, f);
    return except.includes(name)
      ? []
      : lines(f).flatMap((l, i) => (pattern.test(l) ? [`${name}:${i + 1} ${l.trim()}`] : []));
  });
}

describe('i testi dell’app', () => {
  it('speak softly: no exclamation mark, but in what the person sends on WhatsApp', () => {
    const sent = ['lib/invite.ts', 'lib/invito.ts', 'lib/impostazioni.ts'];
    expect(found(/[a-zàèéìòù»]!(?=['"`<]|\s[A-Z]|$)/, sent)).toEqual([]);
  });

  it('use one apostrophe, the straight one', () => {
    expect(found(/[A-Za-zÀ-ú]’/)).toEqual([]);
  });

  it('delete with one verb: « Elimina » (« Cancella » is the key of the code)', () => {
    expect(found(/\b[Cc]ancell(a|are|ata|ate|ato|iamo)\b/, ['lock/PinPad.tsx'])).toEqual([]);
  });

  it('never say who is a man and who is a woman, nor which one is « the other »', () => {
    const word = /\b([Tt]utti e due|[Oo]gnuno|[Ll]'altr[oa]|Benvenut[aeio][ ,.])/;
    // « Tutti e due, insieme » is said of two projects.
    expect(found(word, ['lib/projects.ts'])).toEqual([]);
  });
});
