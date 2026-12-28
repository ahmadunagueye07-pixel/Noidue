// La surveillance des routes de l'app : une réponse 503 ou une erreur devient
// une alerte, une fois la réponse partie. La personne reçoit exactement la
// même réponse qu'avant, et rien de ce qu'elle a écrit n'est gardé.
import 'server-only';
import { type NextRequest, type NextResponse } from 'next/server';
import type { AlertDetail, AlertKind } from '@/lib/admin/alerts';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { databaseDown } from '../db-errors';
import { later } from '../later';
import { noteAlert } from './alerts';
import { bump } from './counters';
import { checkClocks } from './heartbeat';

/** Filled by the route as it goes: who is asking, once it knows. */
export interface Trace {
  userId?: string;
}

const WORD = /^[a-z]+(-[a-z]+)*$/;
const CODE = /^[A-Z][A-Z0-9_]{1,60}$/;
const CLASS = /^[A-Za-z][A-Za-z0-9_$.]{0,60}$/;
const LOOK_MS = 5 * 60_000;

function decoded(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** « PATCH /api/couple/projects/[id] »: the model of an address, no identifier. */
export function routeOf(method: string, pathname: string, params: object): string {
  const names = new Map(Object.entries(params).map(([name, value]) => [String(value), name]));
  const model = pathname.split('/').map((segment) => {
    const name = names.get(decoded(segment));
    if (name !== undefined && segment !== '') return `[${name}]`;
    return segment === '' || WORD.test(segment) ? segment : '[id]';
  });
  return `${method} ${model.join('/')}`;
}

const SYSTEMS: Record<string, string> = { android: 'Android', ios: 'iOS' };

/** « Android 15 · v1.0.0 », from what the app says about itself. */
export function deviceOf(headers: Headers): string | undefined {
  const m = /^(android|ios) (\d{1,3}(?:\.\d{1,3}){0,2}); (\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(
    headers.get('x-noidue-app') ?? '',
  );
  return m ? `${SYSTEMS[m[1]!]} ${m[2]} · v${m[3]}` : undefined;
}

async function codeOf(res: NextResponse): Promise<string | undefined> {
  const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
  return typeof body?.error === 'string' && CODE.test(body.error) ? body.error : undefined;
}

function unavailable(route: string, code: string | undefined): [AlertKind, AlertDetail] {
  if (code === 'PROVIDER_UNAVAILABLE')
    return ['provider', { provider: route.endsWith('/apple') ? 'apple' : 'google' }];
  return [code?.startsWith('STORAGE_') ? 'media' : 'unavailable', { route, ...(code && { code }) }];
}

function broken(route: string, err: unknown): [AlertKind, AlertDetail] {
  if (!(err instanceof Error)) return ['error', { route }];
  if (databaseDown(err)) return ['database', {}];
  const { code } = err as { code?: unknown };
  const known = typeof code === 'string' && CODE.test(code) ? code : undefined;
  return [
    'error',
    { route, ...(CLASS.test(err.name) && { error: err.name }), ...(known && { code: known }) },
  ];
}

let lastLook = 0;

/** If both scheduled tasks stopped, only the traffic of the app can notice. */
function lookAtClocks(): void {
  const now = Date.now();
  if (now - lastLook < LOOK_MS) return;
  lastLook = now;
  later('admin: clocks', () => checkClocks());
}

/** Runs a route in its request context, and notes what breaks in it. */
export async function watched(
  req: NextRequest,
  run: (trace: Trace) => Promise<NextResponse>,
  params?: Promise<object>,
): Promise<NextResponse> {
  return withRequestContext(makeRequestContext(req.headers), async () => {
    const trace: Trace = {};
    lookAtClocks();
    const note = (
      counter: 'error503' | 'error500',
      what: (route: string) => Promise<[AlertKind, AlertDetail]>,
    ) => {
      const device = deviceOf(req.headers);
      later('admin: watch', async () => {
        const route = routeOf(req.method, req.nextUrl.pathname, (await params) ?? {});
        const [kind, detail] = await what(route);
        const who = { ...(trace.userId && { userId: trace.userId }), ...(device && { device }) };
        const [counted] = await Promise.allSettled([bump(counter), noteAlert(kind, detail, who)]);
        if (counted.status === 'rejected') throw counted.reason;
      });
    };
    try {
      const res = await run(trace);
      if (res.status === 503) {
        const copy = res.clone() as NextResponse;
        note('error503', async (route) => unavailable(route, await codeOf(copy)));
      }
      return res;
    } catch (err) {
      note('error500', async (route) => broken(route, err));
      throw err;
    }
  });
}
