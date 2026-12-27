// Connexion de l'app mobile Noidue : le téléphone obtient un ID token natif
// (Apple / Google), on le vérifie ici contre les clés publiques du
// fournisseur, puis on émet nos propres jetons en JSON (pas de cookies).
// N'utilise que les exports de `@/lib/server/auth` (fichier protégé).
import 'server-only';
import { Prisma } from '@prisma/client';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { createAccessToken, createRefreshToken } from '@/lib/server/auth';
import { prisma } from '@/lib/server/prisma';
import { keysUnreachable } from './provider-keys';

export type MobileProvider = 'apple' | 'google';

export interface ProviderIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export interface MobileSession {
  accessToken: string;
  refreshToken: string;
  user: { id: string; firstName: string | null };
}

export type MobileAuthErrorCode =
  | 'INVALID_TOKEN'
  | 'PROVIDER_NOT_CONFIGURED'
  | 'EMAIL_NOT_VERIFIED'
  | 'ACCOUNT_SUSPENDED'
  | 'PROVIDER_UNAVAILABLE';

export class MobileAuthError extends Error {
  constructor(public readonly code: MobileAuthErrorCode) {
    super(code);
  }
}

const PROVIDERS = {
  apple: {
    issuer: ['https://appleid.apple.com'],
    jwksUrl: 'https://appleid.apple.com/auth/keys',
    audience: () => (process.env.APPLE_BUNDLE_ID ? [process.env.APPLE_BUNDLE_ID] : []),
  },
  google: {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs',
    audience: () =>
      (process.env.GOOGLE_MOBILE_CLIENT_IDS ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
  },
} as const;

const remoteJwks = new Map<MobileProvider, JWTVerifyGetKey>();
function jwksFor(provider: MobileProvider): JWTVerifyGetKey {
  let k = remoteJwks.get(provider);
  if (!k) {
    k = createRemoteJWKSet(new URL(PROVIDERS[provider].jwksUrl));
    remoteJwks.set(provider, k);
  }
  return k;
}

export function isProviderConfigured(provider: MobileProvider): boolean {
  return PROVIDERS[provider].audience().length > 0;
}

export async function verifyIdToken(
  provider: MobileProvider,
  idToken: string,
  deps: { jwks?: JWTVerifyGetKey } = {},
): Promise<ProviderIdentity> {
  const cfg = PROVIDERS[provider];
  const audience = cfg.audience();
  if (audience.length === 0) throw new MobileAuthError('PROVIDER_NOT_CONFIGURED');
  let payload: Record<string, unknown>;
  try {
    ({ payload } = await jwtVerify(idToken, deps.jwks ?? jwksFor(provider), {
      issuer: [...cfg.issuer],
      audience,
    }));
  } catch (err) {
    throw new MobileAuthError(keysUnreachable(err) ? 'PROVIDER_UNAVAILABLE' : 'INVALID_TOKEN');
  }
  const sub = payload.sub;
  const email = payload.email;
  if (typeof sub !== 'string' || typeof email !== 'string' || !email) {
    throw new MobileAuthError('INVALID_TOKEN');
  }
  const verified = payload.email_verified;
  const identity: ProviderIdentity = {
    sub,
    email,
    emailVerified: verified === true || verified === 'true',
  };
  const name = payload.given_name ?? payload.name;
  if (typeof name === 'string' && name) identity.name = name;
  return identity;
}

interface SessionUser {
  id: string;
  email: string;
  tokenVersion: number;
  firstName: string | null;
  status: string;
}

const USER_SELECT = {
  id: true,
  email: true,
  tokenVersion: true,
  firstName: true,
  status: true,
} as const;

export async function issueSession(user: SessionUser): Promise<MobileSession> {
  if (user.status === 'SUSPENDED') throw new MobileAuthError('ACCOUNT_SUSPENDED');
  return {
    accessToken: await createAccessToken({
      sub: user.id,
      email: user.email,
      tokenVersion: user.tokenVersion,
    }),
    refreshToken: await createRefreshToken(user.id, user.tokenVersion),
    user: { id: user.id, firstName: user.firstName },
  };
}

/**
 * Find or create the Noidue user behind a provider identity.
 * Unverified emails are refused: auto-linking by an unverified email would
 * let an attacker take over the matching account.
 */
export async function signInMobile(
  identity: ProviderIdentity,
  provider: MobileProvider,
  firstName?: string,
): Promise<MobileSession> {
  if (!identity.emailVerified) throw new MobileAuthError('EMAIL_NOT_VERIFIED');
  const email = identity.email.trim().toLowerCase();
  const displayName = (firstName ?? identity.name)?.trim().slice(0, 40) || null;

  const linked = await prisma.oAuthAccount.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId: identity.sub } },
    select: { userId: true, user: { select: USER_SELECT } },
  });
  if (linked) return issueSession(linked.user);

  // Double tap on first sign-in: the other request may create the user or the
  // link first (P2002). Look the link up, else go round once more.
  for (let attempt = 1; ; attempt++) {
    try {
      return await linkAndIssue(identity, provider, email, displayName);
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
      const again = await prisma.oAuthAccount.findUnique({
        where: { provider_providerAccountId: { provider, providerAccountId: identity.sub } },
        select: { user: { select: USER_SELECT } },
      });
      if (again) return issueSession(again.user);
      if (attempt >= 2) throw err;
    }
  }
}

async function linkAndIssue(
  identity: ProviderIdentity,
  provider: MobileProvider,
  email: string,
  displayName: string | null,
): Promise<MobileSession> {
  let user = await prisma.user.findUnique({ where: { email }, select: USER_SELECT });
  if (user) {
    if (!user.firstName && displayName) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { firstName: displayName },
        select: USER_SELECT,
      });
    }
  } else {
    user = await prisma.user.create({
      data: { email, emailVerifiedAt: new Date(), firstName: displayName, name: displayName },
      select: USER_SELECT,
    });
  }
  await prisma.oAuthAccount.create({
    data: { userId: user.id, provider, providerAccountId: identity.sub },
  });
  return issueSession(user);
}
