// Every notification the server sends opens a screen in the app: a new kind
// added here and forgotten in mobile/src/push/routes.ts would open nothing.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PUSH_COPY } from './push';

const MOBILE = path.resolve(process.cwd(), '..', 'mobile', 'src');
const ROUTES = path.join(MOBILE, 'push', 'routes.ts');

describe('push kinds shared with the app', () => {
  it('the app routes every kind the server sends', () => {
    const app = readFileSync(ROUTES, 'utf8');
    const kinds = Object.keys(PUSH_COPY);
    expect(kinds.length).toBeGreaterThan(10);
    const missing = kinds.filter((kind) => !app.includes(`case '${kind}':`));
    expect(missing, 'add these to routeForPush in mobile/src/push/routes.ts').toEqual([]);
  });

  it('the example shown before the permission says what the server really sends', () => {
    const preview = readFileSync(path.join(MOBILE, 'lib', 'push-preview.ts'), 'utf8');
    expect(preview).toContain(PUSH_COPY.partner_answered.title.replace('{nome}', '${name}'));
    expect(preview).toContain(PUSH_COPY.partner_answered.body);
    expect(preview).toContain(PUSH_COPY.ritual.title);
    expect(preview).toContain(PUSH_COPY.ritual.body);
  });
});
