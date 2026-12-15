// Enveloppe commune des routes /api/couple/* : contexte de requête,
// authentification, CSRF, et traduction des CoupleError en codes HTTP.
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { COUPLE_ERROR_STATUS, CoupleError } from './couple';
import { apiError } from './http';
import { MoodDayError, MoodInputError, TiPensoError } from './mood';
import { RITUAL_ERROR_STATUS, RitualError } from './ritual';
import { authUserId } from './route-auth';

export function coupleRoute(
  handler: (req: NextRequest, userId: string) => Promise<NextResponse>,
): (req: NextRequest) => Promise<NextResponse> {
  return async (req) => {
    const ctx = makeRequestContext(req.headers);
    return withRequestContext(ctx, async () => {
      const userId = await authUserId(req);
      if (userId instanceof NextResponse) return userId;
      try {
        return await handler(req, userId);
      } catch (err) {
        if (err instanceof CoupleError) return apiError(err.code, COUPLE_ERROR_STATUS[err.code]);
        if (err instanceof RitualError) return apiError(err.code, RITUAL_ERROR_STATUS[err.code]);
        if (err instanceof MoodInputError) return apiError(err.code, 400);
        if (err instanceof MoodDayError) return apiError(err.code, 400);
        if (err instanceof TiPensoError) return apiError(err.code, 429);
        throw err;
      }
    });
  };
}
