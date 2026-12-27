// Ce que Postgres répond quand deux personnes agissent au même instant : deux
// transactions qui se croisent, ou une ligne effacée pendant qu'on écrit dessus.
import { Prisma } from '@prisma/client';

/** The Postgres code, when Prisma has none of its own: a raw query, a deadlock. */
function sqlState(err: unknown): string | undefined {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2010')
    return String(err.meta?.code);
  if (err instanceof Prisma.PrismaClientUnknownRequestError)
    return /code: "(\w{5})"/.exec(err.message)?.[1];
  return undefined;
}

const known = (err: unknown): string | undefined =>
  err instanceof Prisma.PrismaClientKnownRequestError ? err.code : undefined;

/** It crossed another transaction, or both blocked each other: it can be done again. */
export function isConflict(err: unknown): boolean {
  const state = sqlState(err);
  return known(err) === 'P2034' || state === '40001' || state === '40P01';
}

/** What it was changing is no longer there, or what it was adding to. */
export function isGone(err: unknown): boolean {
  const code = known(err);
  return code === 'P2025' || code === 'P2003' || sqlState(err) === '23503';
}

/** Somebody has already written the same unique value. */
export const isDuplicate = (err: unknown): boolean => known(err) === 'P2002';

const NO_ANSWER = new Set(['P1000', 'P1001', 'P1002', 'P1008', 'P1010', 'P1017', 'P2024']);

/** The database does not answer, or has no room left to answer. */
export function databaseDown(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'PrismaClientInitializationError') return true;
  return NO_ANSWER.has(String((err as { code?: unknown }).code));
}
