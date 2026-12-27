// Anti-devinette des codes d'invitation : au plus 10 essais par compte et
// 30 par adresse IP toutes les 15 minutes. Un essai réussi est remboursé.
// L'aperçu public d'une invitation a son propre compteur : 30 par IP. La porte
// d'essai de l'administration aussi : 10 par IP.
import 'server-only';
import type { NextRequest } from 'next/server';
import { log } from '@/lib/server/observability/log';
import { redis } from '@/lib/server/redis';
import {
  MemoryRateLimitStore,
  RedisRateLimitStore,
  type RateLimitStore,
} from '@/lib/server/rate-limit-store';

export const JOIN_WINDOW_MS = 15 * 60_000;
export const JOIN_MAX_PER_USER = 10;
export const JOIN_MAX_PER_IP = 30;

const fallbacks = new Map<string, MemoryRateLimitStore>();
function store(prefix = 'rl:noidue:join:'): RateLimitStore {
  if (redis) return new RedisRateLimitStore({ redis, prefix, windowMs: JOIN_WINDOW_MS });
  let fallback = fallbacks.get(prefix);
  if (!fallback) {
    log.warn('noidue limiter using in-memory fallback (Redis absent)', { prefix });
    fallback = new MemoryRateLimitStore({ windowMs: JOIN_WINDOW_MS });
    fallbacks.set(prefix, fallback);
  }
  return fallback;
}

function clientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0]!.trim();
  return req.headers.get('x-real-ip') ?? 'unknown';
}

export interface JoinAttempt {
  limited: boolean;
  /** Give the attempt back (the code was right). */
  refund(): Promise<void>;
}

export async function takeJoinAttempt(
  req: NextRequest,
  userId: string,
  s: RateLimitStore = store(),
): Promise<JoinAttempt> {
  const keys = [`u:${userId}`, `ip:${clientIp(req)}`];
  const [u, ip] = await Promise.all(keys.map((k) => s.increment(k)));
  return {
    limited: u!.totalHits > JOIN_MAX_PER_USER || ip!.totalHits > JOIN_MAX_PER_IP,
    refund: async () => {
      await Promise.all(keys.map((k) => s.decrement(k)));
    },
  };
}

/** Public invite preview: 30 looks per IP per 15 minutes. */
export async function takeInvitePreview(
  req: NextRequest,
  s: RateLimitStore = store('rl:noidue:preview:'),
): Promise<{ limited: boolean }> {
  const hit = await s.increment(`ip:${clientIp(req)}`);
  return { limited: hit.totalHits > JOIN_MAX_PER_IP };
}

/** The test door of the administration: 10 tries per IP per 15 minutes. */
export async function takeDoorTry(
  req: NextRequest,
  s: RateLimitStore = store('rl:noidue:console:'),
): Promise<JoinAttempt> {
  const key = `ip:${clientIp(req)}`;
  const hit = await s.increment(key);
  return {
    limited: hit.totalHits > JOIN_MAX_PER_USER,
    refund: async () => {
      await s.decrement(key);
    },
  };
}
