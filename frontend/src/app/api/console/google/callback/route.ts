// GET /api/console/google/callback — retour de Google. L'adresse doit être
// vérifiée par Google et figurer dans NOIDUE_ADMIN_EMAILS ; sinon « Accès
// refusé », sans rien garder de la personne.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { TRIP_COOKIE } from '@/lib/admin/cookies';
import { finishGoogle } from '@/lib/server/noidue/admin/google';
import { keepCookie, openRoute, withSession } from '@/lib/server/noidue/admin/route';
import { admit } from '@/lib/server/noidue/admin/session';
import { log } from '@/lib/server/observability/log';

const WHY = { REFUSED: 'refus', RETRY: 'expire', UNAVAILABLE: 'panne' } as const;

export const GET = openRoute(async (req) => {
  const go = (path: string) =>
    keepCookie(
      NextResponse.redirect(new URL(path, req.nextUrl), 302),
      TRIP_COOKIE,
      '',
      0,
      '/api/console/google',
    );
  const q = req.nextUrl.searchParams;
  // « Annuler », on Google's side.
  if (q.has('error')) return go('/admin/connexion');
  const result = await finishGoogle({
    code: q.get('code') ?? '',
    state: q.get('state') ?? '',
    cookie: req.cookies.get(TRIP_COOKIE)?.value ?? '',
  });
  const token = result.ok ? await admit(result.email) : null;
  if (token) return withSession(go('/admin/verification'), token);
  const reason = result.ok ? 'REFUSED' : result.reason;
  log.warn('console: sign-in refused', { reason });
  return go(`/admin/connexion?motif=${WHY[reason]}`);
});
