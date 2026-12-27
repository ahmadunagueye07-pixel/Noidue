// Le dessin du cœur est le même à l'écran et sur les images du serveur : deux
// copies d'un seul fichier, qui ne doivent jamais s'écarter.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('filo.ts', () => {
  it('is the same file in the app and on the server', () => {
    const app = readFileSync(join(__dirname, '../../../../../mobile/src/lib/filo.ts'), 'utf8');
    const server = readFileSync(join(__dirname, 'filo.ts'), 'utf8');
    expect(server).toBe(app);
  });
});
