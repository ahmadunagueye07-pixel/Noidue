// Il tuo giardino segreto : des notes pour soi seul (idées, cadeaux, mots à
// garder pour le bon moment). Une par personne et par espace de couple,
// chiffrées en base (AES-256-GCM, NOIDUE_DATA_KEY), jamais visibles par le
// partenaire, jamais dans une notification ni dans les journaux. Dans l'app,
// le jardin ne s'ouvre qu'à travers le verrou (Face ID ou le code de Noidue).
import 'server-only';
import { decrypt, encrypt } from '@/lib/server/crypto';
import { createLogger } from '@/lib/server/logger';
import { prisma } from '@/lib/server/prisma';
import { loadCoupleContext } from './couple';
import type { GardenNoteDTO } from './types';

const log = createLogger();

export const GARDEN_LIMITS = { text: 280, notes: 500 } as const;

export type GardenErrorCode =
  | 'GARDEN_NOT_CONFIGURED'
  | 'GARDEN_FULL'
  | 'INVALID_INPUT'
  | 'NOT_FOUND';

export const GARDEN_ERROR_STATUS: Record<GardenErrorCode, number> = {
  GARDEN_NOT_CONFIGURED: 503,
  GARDEN_FULL: 409,
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
};

export class GardenError extends Error {
  constructor(public readonly code: GardenErrorCode) {
    super(code);
  }
}

function dataKey(): string {
  const k = process.env.NOIDUE_DATA_KEY;
  if (!k) throw new GardenError('GARDEN_NOT_CONFIGURED');
  return k;
}

/** Notes that can still be read (a note under a lost key is left out, not shown broken). */
function readable(
  rows: { id: string; text: string; createdAt: Date }[],
  key: string,
): GardenNoteDTO[] {
  return rows.flatMap((r) => {
    try {
      return [{ id: r.id, text: decrypt(r.text, key), createdAt: r.createdAt.toISOString() }];
    } catch {
      log.warn('garden: unreadable note', { id: r.id });
      return [];
    }
  });
}

/** My notes in this space, newest first. */
export async function listGarden(userId: string): Promise<GardenNoteDTO[]> {
  const key = dataKey();
  const ctx = await loadCoupleContext(userId);
  const rows = await prisma.gardenNote.findMany({
    where: { coupleId: ctx.couple.id, userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return readable(rows, key);
}

export async function addGardenNote(
  userId: string,
  text: string,
  now = new Date(),
): Promise<GardenNoteDTO> {
  const key = dataKey();
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t || t.length > GARDEN_LIMITS.text) throw new GardenError('INVALID_INPUT');
  const ctx = await loadCoupleContext(userId);
  const coupleId = ctx.couple.id;
  const count = await prisma.gardenNote.count({ where: { coupleId, userId } });
  if (count >= GARDEN_LIMITS.notes) throw new GardenError('GARDEN_FULL');
  const row = await prisma.gardenNote.create({
    data: { coupleId, userId, text: encrypt(t, key), createdAt: now },
  });
  return { id: row.id, text: t, createdAt: row.createdAt.toISOString() };
}

/** Only my own note: anyone else's id answers 404. */
export async function deleteGardenNote(userId: string, id: string): Promise<void> {
  const ctx = await loadCoupleContext(userId);
  const r = await prisma.gardenNote.deleteMany({
    where: { id, coupleId: ctx.couple.id, userId },
  });
  if (!r.count) throw new GardenError('NOT_FOUND');
}

/** For my export: my notes in the space being exported (current, or the one I left). */
export async function exportGarden(
  coupleId: string,
  userId: string,
): Promise<{ text: string; createdAt: string }[]> {
  const key = process.env.NOIDUE_DATA_KEY;
  if (!key) return [];
  const rows = await prisma.gardenNote.findMany({
    where: { coupleId, userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return readable(rows, key).map(({ text, createdAt }) => ({ text, createdAt }));
}
