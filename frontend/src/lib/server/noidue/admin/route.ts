// Enveloppe des routes /api/console/* : contexte, écriture depuis nos pages
// seulement, session ouverte en deux pas, et trace d'audit.
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import type { Lang } from '@/lib/admin/alert-texts';
import { ADMIN_COOKIE, LANG_COOKIE, VIEW_COOKIE } from '@/lib/admin/cookies';
import { logAdminAction } from '@/lib/server/admin/audit';
import { verifyCsrf } from '@/lib/server/auth';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { prisma } from '@/lib/server/prisma';
import type { RouteCtx } from '../couple-route';
import { apiError } from '../http';
import { AdminError } from './admin-error';
import { stageOf, type Stage } from './entry';
import { readSession, touchSession, type AdminSessionView } from './session';

type Params = object;
type Route<P extends Params> = (req: NextRequest, ctx?: RouteCtx<P>) => Promise<NextResponse>;

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

function sameHost(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? req.nextUrl.host;
  try {
    return new URL(origin ?? '').host === host;
  } catch {
    return false;
  }
}

/** A write must come from our own pages: header and origin, both. */
function foreignWrite(req: NextRequest): NextResponse | null {
  if (READS.has(req.method)) return null;
  const csrf = verifyCsrf(req);
  if (csrf) return csrf;
  const site = req.headers.get('sec-fetch-site');
  if (site ? site === 'same-origin' : sameHost(req)) return null;
  return apiError('FOREIGN_ORIGIN', 403);
}

type Handler<P> = (req: NextRequest, params: P) => Promise<NextResponse>;

async function answer<P extends Params>(
  handler: Handler<P>,
  req: NextRequest,
  routeCtx?: RouteCtx<P>,
): Promise<NextResponse> {
  try {
    return await handler(req, routeCtx ? await routeCtx.params : ({} as P));
  } catch (err) {
    if (err instanceof AdminError) return apiError(err.code, err.status);
    throw err;
  }
}

/** A route anybody can call from our pages (signing in, choosing a language). */
export function openRoute<P extends Params = Record<string, never>>(handler: Handler<P>): Route<P> {
  return async (req, routeCtx) =>
    withRequestContext(makeRequestContext(req.headers), async () => {
      const res = foreignWrite(req) ?? (await answer(handler, req, routeCtx));
      res.headers.set('cache-control', 'no-store');
      return res;
    });
}

/** A route for the owner, both steps done. A write is a gesture: it counts. */
export function adminRoute<P extends Params = Record<string, never>>(
  handler: (req: NextRequest, admin: AdminSessionView, params: P) => Promise<NextResponse>,
): Route<P> {
  return openRoute<P>(async (req, params) => {
    const token = tokenOf(req);
    const session = await readSession(token);
    if (session?.step !== 'in') return apiError('SIGNED_OUT', 401);
    if (!READS.has(req.method)) await touchSession(token);
    return handler(req, session, params);
  });
}

/** Coupons belong to the production, Premium codes to the beta. */
export function onlyIn(stage: Stage, req: NextRequest): void {
  const view = req.cookies.get(VIEW_COOKIE)?.value;
  if (stageOf(process.env, view).stage !== stage) throw new AdminError('WRONG_STAGE', 409);
}

export function tokenOf(req: NextRequest): string {
  return req.cookies.get(ADMIN_COOKIE)?.value ?? '';
}

const cookie = (path = '/') => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path,
});

export function keepCookie(
  res: NextResponse,
  name: string,
  value: string,
  maxAge: number,
  path?: string,
): NextResponse {
  res.cookies.set(name, value, { ...cookie(path), maxAge });
  return res;
}

/** A preference of this browser. */
export const YEAR = 365 * 24 * 60 * 60;

/** The pages speak this language, and so does what is sent to this person later. */
export async function keepLang(
  res: NextResponse,
  lang: Lang,
  userId: string | null,
): Promise<NextResponse> {
  if (userId) await prisma.adminProfile.update({ where: { userId }, data: { lang } });
  return keepCookie(res, LANG_COOKIE, lang, YEAR);
}

/** The session ends on the server; the cookie only has to outlive it. */
export function withSession(res: NextResponse, token: string): NextResponse {
  return keepCookie(res, ADMIN_COOKIE, token, token ? 12 * 60 * 60 : 0);
}

export async function audit(
  req: NextRequest,
  actorId: string,
  action: `console.${string}`,
  target?: { type: string; id: string },
  metadata?: Record<string, unknown>,
): Promise<void> {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const userAgent = req.headers.get('user-agent')?.slice(0, 300);
  await logAdminAction(prisma, {
    actorId,
    action,
    ...(target ? { targetType: target.type, targetId: target.id } : {}),
    ...(metadata ? { metadata } : {}),
    ...(ip ? { ip } : {}),
    ...(userAgent ? { userAgent } : {}),
  });
}
