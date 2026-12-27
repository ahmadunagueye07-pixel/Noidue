// Ce que les pages de l'administration font dans le navigateur, sans écran :
// écrire au serveur, dire ce qui n'a pas marché, lire un code.
import { COOKIE_PREFIX } from '@/lib/constants';
import type { Lang } from './alert-texts';
import { T, type Texts } from './texts';

export type Answer<R> = { ok: true; data: R } | { ok: false; error: string };

const TIMEOUT_MS = 20_000;

/** Same rule as the app's own calls: the cookie, when this browser has one. */
function csrfToken(): string {
  const mine = `${COOKIE_PREFIX}-csrf=`;
  const pair = document.cookie.split('; ').find((c) => c.startsWith(mine));
  return pair ? decodeURIComponent(pair.slice(mine.length)) : 'console';
}

/** Writes to /api/console/… Never throws, and never sends twice by itself. */
export async function send<R = { ok: true }>(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<Answer<R>> {
  try {
    const res = await fetch(`/api/console/${path}`, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken() },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data: unknown = await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: data as R };
    const named =
      typeof data === 'object' && data !== null && 'error' in data ? data.error : undefined;
    return { ok: false, error: typeof named === 'string' ? named : 'UNKNOWN' };
  } catch {
    return { ok: false, error: 'NETWORK' };
  }
}

/**
 * Asked before a page reads itself again: without an answer, Next would leave
 * the page for the browser's own « no connection ».
 */
export async function reachable(): Promise<boolean> {
  try {
    const res = await fetch('/admin/manifest.webmanifest', {
      method: 'HEAD',
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const WORDS = new Map<string, (t: Texts) => string>([
  ['NETWORK', (t) => t.errors.network],
  ['NOT_FOUND', (t) => t.errors.gone],
  ['CODE_TAKEN', (t) => t.coupons.taken],
  ['CODE_USED', (t) => t.errors.codeUsed],
  ['WRONG_STAGE', (t) => t.errors.wrongStage],
  ['LOCKED', (t) => t.signIn.locked],
  ['SPENT_CODE', (t) => t.twoSteps.spent],
  ['NO_CHANNEL', (t) => t.notify.noChannel],
  ['NOT_SENT', (t) => t.notify.notSent],
  ['MAIL_NOT_READY', (t) => t.notify.mailOff],
]);

export const errorText = (error: string, lang: Lang): string =>
  (WORDS.get(error) ?? ((t: Texts) => t.errors.unknown))(T[lang]);

export const CODE_LENGTH = 6;

export const digits = (raw: string): string => raw.replace(/\D/g, '').slice(0, CODE_LENGTH);

export type PushSupport = 'ready' | 'blocked' | 'iphone' | 'unsupported';

export function pushSupport(b: {
  worker: boolean;
  push: boolean;
  permission: NotificationPermission | null;
  /** iPhone or iPad: only a page put on the home screen may ask. */
  apple: boolean;
}): PushSupport {
  if (!b.worker || !b.push || b.permission === null) return b.apple ? 'iphone' : 'unsupported';
  return b.permission === 'denied' ? 'blocked' : 'ready';
}
