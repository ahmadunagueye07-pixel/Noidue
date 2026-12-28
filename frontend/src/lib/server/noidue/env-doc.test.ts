// Every setting the Noidue server reads is documented in .env.example: the
// person deploying it never has to read the code to find a missing key.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import fg from 'fast-glob';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(process.cwd(), '..');
const NOIDUE = [
  'src/lib/server/noidue/**/*.ts',
  'src/app/api/console/**/*.ts',
  'src/app/admin/**/*.{ts,tsx}',
  'src/proxy.ts',
];

describe('.env.example documents the Noidue settings', () => {
  it('lists every variable the Noidue server code reads', () => {
    const example = readFileSync(path.join(ROOT, '.env.example'), 'utf8');
    const used = new Set<string>();
    for (const file of fg.sync(NOIDUE, { ignore: ['**/*.test.ts'] })) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(/\benv\.([A-Z][A-Z0-9_]+)/g)) used.add(m[1]!);
    }
    used.delete('NODE_ENV');
    used.delete('VERCEL_ENV'); // set by Vercel itself
    expect(used.size).toBeGreaterThan(5);
    const missing = [...used].filter((name) => !new RegExp(`^${name}=`, 'm').test(example));
    expect(missing, 'add these to .env.example, section 15').toEqual([]);
  });
});
