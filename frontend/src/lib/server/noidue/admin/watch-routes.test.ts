// Tripwire: every route of the app is watched. A new one written without the
// common wrapper would break in silence.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fg from 'fast-glob';
import { expect, it } from 'vitest';

const root = join(__dirname, '../../../../app/api');
const routes = fg.sync(
  [
    'couple/**/route.ts',
    'me/**/route.ts',
    'mobile/**/route.ts',
    'invite/**/route.ts',
    'app/**/route.ts',
    'cron/couple-ritual/route.ts',
    'cron/push-drain/route.ts',
  ],
  { cwd: root },
);

it('every route of the app goes through the watch', () => {
  expect(routes.length).toBeGreaterThan(40);
  const blind = routes.filter((file) => {
    const code = readFileSync(join(root, file), 'utf8');
    const count = (pattern: RegExp) => [...code.matchAll(pattern)].length;
    // The scheduled tasks answer GET and POST with the same function.
    const twice = count(/export const POST = handle;/g);
    const exported = count(
      /export (?:const|async function|function) (?:GET|POST|PUT|PATCH|DELETE)\b/g,
    );
    return (
      count(/\b(?:coupleRoute|providerSignIn|watched)(?:<[^(]*>)?\(/g) <
      Math.max(1, exported - twice)
    );
  });
  expect(blind).toEqual([]);
});
