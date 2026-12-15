// GET /api/invite/[code] — aperçu public d'une invitation, pour l'écran
// « Un invito da Giulia » avant la connexion : le prénom et l'état, rien
// d'autre. Limité à 30 consultations par IP toutes les 15 minutes.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { invitePreview } from '@/lib/server/noidue/couple';
import { apiError } from '@/lib/server/noidue/http';
import { takeInvitePreview } from '@/lib/server/noidue/join-limit';

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ code: string }> },
): Promise<NextResponse> {
  const reqCtx = makeRequestContext(req.headers);
  return withRequestContext(reqCtx, async () => {
    if ((await takeInvitePreview(req)).limited) return apiError('TOO_MANY_ATTEMPTS', 429);
    const { code } = await ctx.params;
    const preview = await invitePreview(code.slice(0, 200));
    if (!preview) return apiError('INVITE_NOT_FOUND', 404);
    return NextResponse.json(preview, { headers: { 'cache-control': 'no-store' } });
  });
}
