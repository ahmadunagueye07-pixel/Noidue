// Anti-devinette des codes d'invitation : au plus 10 essais par compte et
// 30 par adresse IP toutes les 15 minutes. Un essai réussi est remboursé.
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

let fallback: MemoryRateLimitStore | null = null;
function store(): RateLimitStore {
  if (redis)
    return new RedisRateLimitStore({ redis, prefix: 'rl:noidue:join:', windowMs: JOIN_WINDOW_MS });
  if (!fallback) {
    log.warn('noidue join limiter using in-memory fallback (Redis absent)');
    fallback = new MemoryRateLimitStore({ windowMs: JOIN_WINDOW_MS });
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
