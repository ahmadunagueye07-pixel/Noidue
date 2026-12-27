// Enveloppe commune des routes /api/couple/* : contexte de requête,
// authentification, CSRF, et traduction des CoupleError en codes HTTP. Ce qui
// casse malgré tout devient une alerte de l'administration (admin/watch.ts).
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { log } from '@/lib/server/observability/log';
import { prisma } from '@/lib/server/prisma';
import { PREMIUM_CODE_STATUS, PremiumCodeError } from './admin/premium-codes';
import { watched, type Trace } from './admin/watch';
import { COUPLE_ERROR_STATUS, CoupleError } from './couple';
import { isConflict, isGone } from './db-errors';
import { GAME_ERROR_STATUS, GameError } from './game-access';
import { GARDEN_ERROR_STATUS, GardenError } from './garden';
import { apiError } from './http';
import { MEDIA_ERROR_STATUS, MediaError } from './memories';
import { MoodDayError, MoodInputError, TiPensoError } from './mood';
import { RITUAL_ERROR_STATUS, RitualError } from './ritual';
import { authUserId } from './route-auth';

/** Next passes the dynamic segments as `ctx.params` (a Promise). */
export interface RouteCtx<P> {
  params: Promise<P>;
}

export function coupleRoute<P extends object = Record<string, never>>(
  handler: (req: NextRequest, userId: string, params: P) => Promise<NextResponse>,
): (req: NextRequest, routeCtx?: RouteCtx<P>) => Promise<NextResponse> {
  return async (req, routeCtx) => {
    const run = async (trace: Trace): Promise<NextResponse> => {
      const userId = await authUserId(req);
      if (userId instanceof NextResponse) return userId;
      trace.userId = userId;
      try {
        const params = routeCtx ? await routeCtx.params : ({} as P);
        return await handler(req, userId, params);
      } catch (err) {
        if (err instanceof CoupleError) return apiError(err.code, COUPLE_ERROR_STATUS[err.code]);
        if (err instanceof RitualError) return apiError(err.code, RITUAL_ERROR_STATUS[err.code]);
        if (err instanceof MoodInputError) return apiError(err.code, 400);
        if (err instanceof MoodDayError) return apiError(err.code, 400);
        if (err instanceof TiPensoError) return apiError(err.code, 429);
        if (err instanceof GameError) return apiError(err.code, GAME_ERROR_STATUS[err.code]);
        if (err instanceof MediaError) return apiError(err.code, MEDIA_ERROR_STATUS[err.code]);
        if (err instanceof GardenError) return apiError(err.code, GARDEN_ERROR_STATUS[err.code]);
        if (err instanceof PremiumCodeError)
          return apiError(err.code, PREMIUM_CODE_STATUS[err.code]);
        // It went away while it was being written on: my partner erased their
        // account, or deleted the same thing. The answer is the one of a
        // moment later, not a technical error.
        if (isGone(err) || isConflict(err)) {
          const mine = await prisma.coupleMember.findUnique({
            where: { userId },
            select: { userId: true },
          });
          const code = !mine ? 'NO_COUPLE' : isGone(err) ? 'NOT_FOUND' : null;
          if (code) {
            log.warn('couple: gone while being written', {
              userId,
              code,
              cause: (err as { code?: string }).code ?? 'conflict',
            });
            return apiError(code, COUPLE_ERROR_STATUS[code]);
          }
        }
        throw err;
      }
    };
    return watched(req, run, routeCtx?.params);
  };
}
