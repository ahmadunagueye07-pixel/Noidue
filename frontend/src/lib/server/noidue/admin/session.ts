// La session de l'administration : à part de celle de l'app, en base pour
// pouvoir être coupée, et ouverte en deux pas (l'adresse, puis le code à 6
// chiffres). Le navigateur garde un jeton ; la base n'en garde que l'empreinte.
import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { Prisma, type AdminProfile } from '@prisma/client';
import { decrypt, encrypt } from '@/lib/server/crypto';
import { prisma } from '@/lib/server/prisma';
import { isAdminEmail } from './entry';
import { matchingStep, newSecret } from './totp';

const MINUTE = 60_000;
/** « Session fermée automatiquement après 30 minutes sans activité. » */
export const IDLE_MS = 30 * MINUTE;
const LONGEST_MS = 12 * 60 * MINUTE;
/** The time left to type the code, or to set the authenticator app up. */
const FIRST_STEP_MS = 15 * MINUTE;
const TRY_WINDOW_MS = 15 * MINUTE;
const MAX_TRIES = 5;

/** setup: no key yet; code: a code is asked; in: both steps are done. */
export type AdminStep = 'setup' | 'code' | 'in';

export interface AdminSessionView {
  id: string;
  userId: string;
  email: string;
  step: AdminStep;
}

export type CodeResult =
  | { ok: true; token: string; firstKey: boolean }
  /** SPENT: a right code, which has served already. */
  | { ok: false; reason: 'WRONG' | 'SPENT' | 'LOCKED' | 'SIGNED_OUT' };

const fingerprint = (token: string) => createHash('sha256').update(token).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
const seal = (secret: string) => encrypt(secret, process.env.NOIDUE_DATA_KEY ?? '');
const unseal = (sealed: string) => decrypt(sealed, process.env.NOIDUE_DATA_KEY ?? '');

/**
 * A lost phone: whoever holds the server writes a date in its settings, and
 * the keys confirmed before that date open nothing any more.
 */
function hasKey(profile: AdminProfile | null, now: Date): boolean {
  if (!profile?.totpSecret || !profile.totpSince) return false;
  const reset = Date.parse(process.env.NOIDUE_ADMIN_TOTP_RESET ?? '');
  if (Number.isNaN(reset) || reset > now.getTime()) return true;
  return profile.totpSince.getTime() >= reset;
}

async function load(token: string, now: Date) {
  if (!token) return null;
  const row = await prisma.adminSession.findUnique({
    where: { tokenHash: fingerprint(token) },
    include: {
      user: { select: { email: true, status: true, tokenVersion: true, adminProfile: true } },
    },
  });
  if (!row) return null;
  const { user } = row;
  if (user.status !== 'ACTIVE' || user.tokenVersion !== row.tokenVersion) return null;
  if (!isAdminEmail(user.email)) return null;

  const age = now.getTime() - row.createdAt.getTime();
  const keyed = hasKey(user.adminProfile, now);
  if (row.verifiedAt) {
    // The key was voided while this session was open: it is not the one that
    // gets to choose the next key.
    if (!keyed) return null;
    if (age >= LONGEST_MS || now.getTime() - row.seenAt.getTime() >= IDLE_MS) return null;
    return { row, profile: user.adminProfile, email: user.email, step: 'in' as const };
  }
  if (age >= FIRST_STEP_MS) return null;
  if (!keyed && !row.newSecret) return null;
  const step: AdminStep = keyed ? 'code' : 'setup';
  return { row, profile: user.adminProfile, email: user.email, step };
}

/**
 * The first step: this address was just proven (Google, or the test door).
 * Null when it is not one of the administration's: nothing is kept of it.
 */
export async function admit(address: string, now = new Date()): Promise<string | null> {
  const email = address.trim().toLowerCase();
  if (!isAdminEmail(email)) return null;
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, emailVerifiedAt: now },
    update: {},
    select: { id: true, status: true, tokenVersion: true },
  });
  if (user.status !== 'ACTIVE') return null;
  const userId = user.id;
  const profile = await prisma.adminProfile.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });

  const before = (ms: number) => new Date(now.getTime() - ms);
  await prisma.adminSession.deleteMany({
    where: {
      userId,
      OR: [
        { createdAt: { lte: before(LONGEST_MS) } },
        { verifiedAt: null, createdAt: { lte: before(FIRST_STEP_MS) } },
        { verifiedAt: { not: null }, seenAt: { lte: before(IDLE_MS) } },
      ],
    },
  });
  const token = newToken();
  await prisma.adminSession.create({
    data: {
      tokenHash: fingerprint(token),
      userId,
      tokenVersion: user.tokenVersion,
      // The key belongs to this session until a code proves it was copied:
      // nobody else can have seen it.
      newSecret: hasKey(profile, now) ? null : seal(newSecret()),
      seenAt: now,
      createdAt: now,
    },
  });
  return token;
}

export async function readSession(
  token: string,
  now = new Date(),
): Promise<AdminSessionView | null> {
  const s = await load(token, now);
  return s && { id: s.row.id, userId: s.row.userId, email: s.email, step: s.step };
}

/** The key to put in the authenticator app; null unless none is set yet. */
export async function proposedSecret(token: string, now = new Date()): Promise<string | null> {
  const s = await load(token, now);
  return s?.step === 'setup' && s.row.newSecret ? unseal(s.row.newSecret) : null;
}

/** Counts a try before looking at the code: tries sent together all count. */
async function takeTry(userId: string, now: Date): Promise<boolean> {
  const since = new Date(now.getTime() - TRY_WINDOW_MS);
  const first = Prisma.sql`("triesSince" IS NULL OR "triesSince" <= ${since})`;
  // A single statement: a right code sent at the same moment empties the count.
  const taken = await prisma.$executeRaw`
    UPDATE "AdminProfile" SET
      "tries" = CASE WHEN ${first} THEN 1 ELSE "tries" + 1 END,
      "triesSince" = CASE WHEN ${first} THEN ${now} ELSE "triesSince" END
    WHERE "userId" = ${userId} AND (${first} OR "tries" < ${MAX_TRIES})`;
  return taken > 0;
}

/** The second step. The token changes: the one of the first step is spent. */
export async function verifyCode(
  token: string,
  code: string,
  now = new Date(),
): Promise<CodeResult> {
  const s = await load(token, now);
  if (!s || s.step === 'in') return { ok: false, reason: 'SIGNED_OUT' };
  const { id, userId } = s.row;
  if (!(await takeTry(userId, now))) return { ok: false, reason: 'LOCKED' };

  const firstKey = s.step === 'setup';
  const sealed = firstKey ? s.row.newSecret : s.profile?.totpSecret;
  const step = sealed ? matchingStep(unseal(sealed), code, now) : null;
  if (step === null) return { ok: false, reason: 'WRONG' };

  const fresh = newToken();
  const calm = { totpLastStep: step, tries: 0, triesSince: null };
  return prisma.$transaction(async (tx): Promise<CodeResult> => {
    // The stored key must still be the one this session saw: of two phones
    // set up together, or of the same code sent twice, only one goes through.
    const seen = { userId, totpSecret: s.profile?.totpSecret ?? null };
    const kept = firstKey
      ? await tx.adminProfile.updateMany({
          where: seen,
          data: { ...calm, totpSecret: s.row.newSecret, totpSince: now },
        })
      : await tx.adminProfile.updateMany({
          where: { ...seen, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
          data: calm,
        });
    if (kept.count === 0) return { ok: false, reason: firstKey ? 'SIGNED_OUT' : 'SPENT' };
    if (firstKey) await tx.adminSession.deleteMany({ where: { userId, id: { not: id } } });
    const opened = await tx.adminSession.updateMany({
      where: { id, verifiedAt: null },
      data: { tokenHash: fingerprint(fresh), verifiedAt: now, seenAt: now, newSecret: null },
    });
    if (opened.count === 0) return { ok: false, reason: 'SIGNED_OUT' };
    return { ok: true, token: fresh, firstKey };
  });
}

/** A gesture on the page: 30 more minutes. A closed session stays closed. */
export async function touchSession(token: string, now = new Date()): Promise<boolean> {
  const s = await load(token, now);
  if (s?.step !== 'in') return false;
  const alive = await prisma.adminSession.updateMany({
    where: { id: s.row.id, seenAt: { gt: new Date(now.getTime() - IDLE_MS) } },
    data: { seenAt: now },
  });
  return alive.count > 0;
}

export async function closeSession(token: string): Promise<void> {
  await prisma.adminSession.deleteMany({ where: { tokenHash: fingerprint(token) } });
}
