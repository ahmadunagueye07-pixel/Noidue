import { NextRequest } from 'next/server';
import { expect, it } from 'vitest';
import { describeDb, makeUser } from '@/test-utils/noidue-db';
import { createCouple } from '@/lib/server/noidue/couple';
import { GET } from './[code]/route';

const get = (code: string, ip: string) =>
  GET(new NextRequest(`https://test/api/invite/${code}`, { headers: { 'x-forwarded-for': ip } }), {
    params: Promise.resolve({ code }),
  });

describeDb('GET /api/invite/[code]', () => {
  it('public: no session needed; 404 for an unknown code', async () => {
    const g = await makeUser('Giulia');
    const c = await createCouple(g);
    const res = await get(c.inviteCode, '10.0.0.1');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ inviter: 'Giulia', status: 'OPEN' });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect((await get('ZZ999Z', '10.0.0.1')).status).toBe(404);
  });

  it('30 looks per IP per 15 minutes, then 429', async () => {
    for (let i = 0; i < 30; i++) expect((await get('ZZ999Z', '10.0.0.9')).status).toBe(404);
    const limited = await get('ZZ999Z', '10.0.0.9');
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: 'TOO_MANY_ATTEMPTS' });
    expect((await get('ZZ999Z', '10.0.0.10')).status).toBe(404);
  });
});
