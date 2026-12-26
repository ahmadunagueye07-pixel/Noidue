import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { encrypt, generateKey } from '@/lib/server/crypto';
import { deleteAccount, exportData, leaveCouple } from './account';
import { createCouple, joinCouple } from './couple';
import { addGardenNote, deleteGardenNote, GARDEN_LIMITS, listGarden } from './garden';

const NOW = new Date('2026-12-12T19:47:00Z');
const later = (min: number) => new Date(NOW.getTime() + min * 60_000);
const KEY = generateKey();

beforeEach(() => vi.stubEnv('NOIDUE_DATA_KEY', KEY));
afterEach(() => vi.unstubAllEnvs());

const code = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: unknown) => (e as { code?: string }).code ?? String(e),
  );

async function pair(a = 'Giulia', b = 'Marco') {
  const g = await makeUser(a);
  const m = await makeUser(b);
  const c = await createCouple(g, NOW);
  await joinCouple(m, c.inviteCode, NOW);
  return { g, m, coupleId: c.id, inviteCode: c.inviteCode };
}

describeDb('il giardino segreto', () => {
  it('my notes are mine alone: newest first, never shown to my partner or anyone else', async () => {
    const { g, m } = await pair();
    await addGardenNote(g, { text: 'Regalo: il libro di poesie che guardava a Bologna' }, NOW);
    const second = await addGardenNote(g, { text: '  Prenotare   la cena  \n al lago ' }, later(1));
    expect(second.text).toBe('Prenotare la cena al lago');
    expect((await listGarden(g)).map((n) => n.text)).toEqual([
      'Prenotare la cena al lago',
      'Regalo: il libro di poesie che guardava a Bologna',
    ]);
    expect(await listGarden(m)).toEqual([]);
    const other = await pair('Sara', 'Luca');
    expect(await listGarden(other.g)).toEqual([]);
    // Nothing about it reaches the partner.
    expect(await testDb.pushJob.count({ where: { userId: m } })).toBe(0);
  });

  it('stored encrypted: the database never holds the words', async () => {
    const { g } = await pair();
    await addGardenNote(g, { text: 'Anello: misura 14' }, NOW);
    const row = await testDb.gardenNote.findFirstOrThrow();
    expect(row.text).not.toContain('Anello');
    expect(row.text.split(':')).toHaveLength(3);
  });

  it('1 to 280 characters, at most 500 notes', async () => {
    const { g, coupleId } = await pair();
    for (const bad of ['', '   \n ', 'x'.repeat(GARDEN_LIMITS.text + 1)])
      expect(await code(addGardenNote(g, { text: bad }, NOW))).toBe('INVALID_INPUT');
    expect(
      (await addGardenNote(g, { text: 'x'.repeat(GARDEN_LIMITS.text) }, NOW)).text,
    ).toHaveLength(280);
    await testDb.gardenNote.createMany({
      data: Array.from({ length: GARDEN_LIMITS.notes - 1 }, () => ({
        coupleId,
        userId: g,
        text: encrypt('nota', KEY),
      })),
    });
    expect(await code(addGardenNote(g, { text: 'una di troppo' }, NOW))).toBe('GARDEN_FULL');
  });

  it('delete: only my own note', async () => {
    const { g, m } = await pair();
    const note = await addGardenNote(g, { text: 'Sorpresa per marzo' }, NOW);
    expect(await code(deleteGardenNote(m, note.id))).toBe('NOT_FOUND');
    const other = await pair('Sara', 'Luca');
    expect(await code(deleteGardenNote(other.g, note.id))).toBe('NOT_FOUND');
    await deleteGardenNote(g, note.id);
    expect(await listGarden(g)).toEqual([]);
    expect(await code(deleteGardenNote(g, note.id))).toBe('NOT_FOUND');
  });

  it('without the key: a calm 503; a note under another key is left out, not shown broken', async () => {
    const { g, coupleId } = await pair();
    await addGardenNote(g, { text: 'Leggibile' }, NOW);
    await testDb.gardenNote.create({
      data: { coupleId, userId: g, text: encrypt('Altra chiave', generateKey()) },
    });
    expect((await listGarden(g)).map((n) => n.text)).toEqual(['Leggibile']);
    vi.stubEnv('NOIDUE_DATA_KEY', '');
    expect(await code(listGarden(g))).toBe('GARDEN_NOT_CONFIGURED');
    expect(await code(addGardenNote(g, { text: 'x' }, NOW))).toBe('GARDEN_NOT_CONFIGURED');
  });

  it('needs a complete, open space', async () => {
    const lone = await makeUser('Anna');
    expect(await code(listGarden(lone))).toBe('NO_COUPLE');
    await createCouple(lone, NOW);
    expect(await code(addGardenNote(lone, { text: 'x' }, NOW))).toBe('COUPLE_INCOMPLETE');
  });

  it('leaving: my notes wait with the closed space and come back with me; my export carries them', async () => {
    const { g, m, inviteCode } = await pair();
    await addGardenNote(g, { text: 'Idea per il compleanno' }, NOW);
    await addGardenNote(m, { text: 'Nota di Marco' }, NOW);
    await leaveCouple(g, later(1));
    const exported = await exportData(g, later(2));
    expect(exported.garden).toEqual([
      { text: 'Idea per il compleanno', createdAt: NOW.toISOString() },
    ]);
    await joinCouple(g, inviteCode, later(3));
    expect((await listGarden(g)).map((n) => n.text)).toEqual(['Idea per il compleanno']);
    expect((await exportData(m, later(4))).garden).toEqual([
      { text: 'Nota di Marco', createdAt: NOW.toISOString() },
    ]);
  });

  it('deleting my account erases my notes', async () => {
    const { g, m } = await pair();
    await addGardenNote(g, { text: 'Da dimenticare' }, NOW);
    await addGardenNote(m, { text: 'Anche questa' }, NOW);
    await deleteAccount(g, later(1));
    expect(await testDb.gardenNote.count()).toBe(0);
  });
});
