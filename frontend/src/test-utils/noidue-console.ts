// Test helper for the administration's routes: a request as the browser sends
// it (session cookie, anti-CSRF header, same origin), and a signed-in owner.
import { NextRequest } from 'next/server';
import { ADMIN_COOKIE } from '@/lib/admin/cookies';
import { admit, proposedSecret, verifyCode } from '@/lib/server/noidue/admin/session';
import { stepOf, totpAt } from '@/lib/server/noidue/admin/totp';

export const OWNER = 'porteur@example.com';

export interface Browser {
  token?: string;
  headers?: Record<string, string | null>;
  cookies?: Record<string, string>;
}

export function fromBrowser(
  method: string,
  path: string,
  body?: unknown,
  { token, headers = {}, cookies = {} }: Browser = {},
): NextRequest {
  const all: Record<string, string | null> = {
    'content-type': 'application/json',
    'x-csrf-token': 'console',
    'sec-fetch-site': 'same-origin',
    'user-agent': 'Vitest',
    cookie: Object.entries({ ...(token ? { [ADMIN_COOKIE]: token } : {}), ...cookies })
      .map(([k, v]) => `${k}=${v}`)
      .join('; '),
    ...headers,
  };
  const sent = Object.entries(all).filter((h): h is [string, string] => h[1] !== null);
  return new NextRequest(`https://noidue.example${path}`, {
    method,
    headers: Object.fromEntries(sent),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/** Both steps done now. NOIDUE_ADMIN_EMAILS must list the address. */
export async function signedInOwner(email = OWNER): Promise<{ token: string; userId: string }> {
  const now = new Date();
  const first = await admit(email, now);
  if (!first) throw new Error('not in NOIDUE_ADMIN_EMAILS');
  const secret = await proposedSecret(first, now);
  const done = await verifyCode(first, totpAt(secret!, stepOf(now)), now);
  if (!done.ok) throw new Error(done.reason);
  const { testDb } = await import('./noidue-db');
  const user = await testDb.user.findUniqueOrThrow({ where: { email } });
  return { token: done.token, userId: user.id };
}
