// Enveloppe commune des routes /api/couple/* : contexte de requête,
// authentification, CSRF, et traduction des CoupleError en codes HTTP.
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { COUPLE_ERROR_STATUS, CoupleError } from './couple';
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
    const ctx = makeRequestContext(req.headers);
    return withRequestContext(ctx, async () => {
      const userId = await authUserId(req);
      if (userId instanceof NextResponse) return userId;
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
        throw err;
      }
    });
  };
}
