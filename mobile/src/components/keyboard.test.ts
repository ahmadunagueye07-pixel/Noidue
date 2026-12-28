// Le clavier ne doit jamais cacher ce qu'on écrit : la règle de mobile/AGENTS.md,
// vérifiée sur le code, puisqu'aucun aperçu sur ordinateur n'a de clavier d'écran.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.tsx'))
  .map((name) => ({ name, code: readFileSync(`${SRC}/${name}`, 'utf8') }));

/** What a person writes in, directly on a page. A `Sheet` or a `GameFrame` brings its own. */
const WRITES = /<(TextInput|Field|CodeInput|SignInButtons)\b/;

describe('the keyboard', () => {
  it('leaves every page one can write on above it', () => {
    const pages = files.filter((f) => f.name.startsWith('app') && WRITES.test(f.code));
    expect(pages.length).toBeGreaterThan(3);
    expect(
      pages.filter((f) => !f.code.includes('<KeyboardAvoidingView')).map((f) => f.name),
    ).toEqual([]);
  });

  it('is avoided the same way everywhere, on Android too', () => {
    const views = files.flatMap((f) => f.code.match(/<KeyboardAvoidingView\b[^>]*>/g) ?? []);
    expect(views.length).toBeGreaterThan(6);
    expect(views.filter((v) => !v.includes('behavior="padding"'))).toEqual([]);
  });
});
