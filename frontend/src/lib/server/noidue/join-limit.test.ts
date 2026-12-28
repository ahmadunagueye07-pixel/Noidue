import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { MemoryRateLimitStore } from '@/lib/server/rate-limit-store';
import { JOIN_MAX_PER_IP, JOIN_MAX_PER_USER, takeJoinAttempt } from './join-limit';

const req = (ip: string) =>
  new NextRequest('http://localhost/api/couple/join', { headers: { 'x-forwarded-for': ip } });

describe('takeJoinAttempt', () => {
  it('blocks a user after too many wrong codes', async () => {
    const s = new MemoryRateLimitStore({ windowMs: 60_000 });
    for (let i = 0; i < JOIN_MAX_PER_USER; i++)
      expect((await takeJoinAttempt(req(`10.0.0.${i}`), 'u1', s)).limited).toBe(false);
    expect((await takeJoinAttempt(req('10.0.1.1'), 'u1', s)).limited).toBe(true);
  });
  it('blocks an IP spreading guesses over many accounts', async () => {
    const s = new MemoryRateLimitStore({ windowMs: 60_000 });
    for (let i = 0; i < JOIN_MAX_PER_IP; i++)
      expect((await takeJoinAttempt(req('1.2.3.4'), `u${i}`, s)).limited).toBe(false);
    expect((await takeJoinAttempt(req('1.2.3.4'), 'fresh', s)).limited).toBe(true);
  });
  it('does not count a successful join', async () => {
    const s = new MemoryRateLimitStore({ windowMs: 60_000 });
    for (let i = 0; i < JOIN_MAX_PER_USER + 5; i++) {
      const a = await takeJoinAttempt(req('5.5.5.5'), 'ok', s);
      expect(a.limited).toBe(false);
      await a.refund();
    }
  });
});
