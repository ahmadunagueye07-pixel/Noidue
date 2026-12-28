// Ce que toutes les parties des Giochi partagent : les refus et l'accès Premium.
import 'server-only';
import type { Couple } from '@prisma/client';

export type GameErrorCode = 'NOT_FOUND' | 'PREMIUM_REQUIRED' | 'INVALID_INPUT' | 'OUT_OF_ORDER';
export const GAME_ERROR_STATUS: Record<GameErrorCode, number> = {
  NOT_FOUND: 404,
  PREMIUM_REQUIRED: 403,
  INVALID_INPUT: 400,
  OUT_OF_ORDER: 409,
};

export class GameError extends Error {
  constructor(public readonly code: GameErrorCode) {
    super(code);
  }
}

/** Premium or still in the free trial: « 1 abbonamento per due ». */
export function isPremium(c: Pick<Couple, 'premiumUntil' | 'trialEndsAt'>, now: Date): boolean {
  return (!!c.premiumUntil && c.premiumUntil > now) || (!!c.trialEndsAt && c.trialEndsAt > now);
}
