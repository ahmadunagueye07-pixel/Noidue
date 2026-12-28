// Le filtre devant les pages. Next n'en exécute qu'un, celui-ci : deux filtres
// se masqueraient l'un l'autre.
//
// Devant l'administration : rien d'autre que nos fichiers ne s'y exécute,
// aucune copie n'est gardée, aucun moteur ne la lit, et qui n'a pas de session
// va à la connexion. Il n'ouvre aucun droit : chaque page et chaque route
// vérifie la session elle-même.
import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE } from '@/lib/admin/cookies';
import { signInPath } from '@/lib/admin/next-page';
import { refreshGate } from '@/lib/server/auth/refresh-gate';

/** Before the session: the way in, and what a browser asks for without cookies. */
const OPEN = new Set(['/admin/connexion', '/admin/sw.js', '/admin/manifest.webmanifest']);

function contentPolicy(nonce: string): string {
  const dev = process.env.NODE_ENV !== 'production';
  return [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // The development server injects its styles without a nonce.
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

function adminPage(req: NextRequest): NextResponse {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const policy = contentPolicy(nonce);
  const { pathname, searchParams } = req.nextUrl;

  let res: NextResponse;
  if (!OPEN.has(pathname) && !req.cookies.get(ADMIN_COOKIE)?.value) {
    const alert = searchParams.get('alerte');
    const here = alert === null ? pathname : `${pathname}?alerte=${alert}`;
    res = NextResponse.redirect(new URL(signInPath(here), req.nextUrl), 307);
  } else {
    // Next reads the policy here, and puts the nonce on its own scripts.
    const headers = new Headers(req.headers);
    headers.set('content-security-policy', policy);
    res = NextResponse.next({ request: { headers } });
  }
  res.headers.set('content-security-policy', policy);
  res.headers.set('cache-control', 'no-store');
  res.headers.set('x-robots-tag', 'noindex, nofollow');
  res.headers.set('referrer-policy', 'same-origin');
  return res;
}

export function proxy(req: NextRequest): NextResponse {
  return /^\/admin(\/|$)/.test(req.nextUrl.pathname) ? adminPage(req) : refreshGate(req);
}

export const config = {
  matcher: [
    // Every page: neither the API, nor what has an extension.
    '/((?!_next/static|_next/image|favicon.ico|api/|.*\\..*).*)',
    '/admin/:path*',
  ],
};
