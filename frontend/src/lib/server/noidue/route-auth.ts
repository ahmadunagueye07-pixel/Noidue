// Authentification commune des routes Noidue (Bearer depuis l'app mobile,
// ou cookie depuis le web) + CSRF pour les mutations.
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { verifyCsrf } from '@/lib/server/auth';
import { requireAuth } from '@/lib/server/middleware';

/** Returns the caller's user id, or the NextResponse to send back. */
export async function authUserId(req: NextRequest): Promise<string | NextResponse> {
  const csrf = verifyCsrf(req);
  if (csrf) return csrf;
  const auth = await requireAuth(req.headers.get('authorization'));
  if (auth instanceof NextResponse) return auth;
  return auth.user.sub;
}
