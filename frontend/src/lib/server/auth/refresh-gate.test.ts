import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** The settings are read when the server starts. */
async function gate(path: string, cookies: string, protectedPages = '/dashboard,/account') {
  vi.stubEnv('AUTH_PROTECTED_PREFIXES', protectedPages);
  const { refreshGate } = await import('./refresh-gate');
  const res = refreshGate(
    new NextRequest(`https://app.example${path}`, cookies ? { headers: { cookie: cookies } } : {}),
  );
  return res.headers.get('location') ?? 'shown';
}

describe('a protected page whose access cookie has expired', () => {
  it('goes through the refresh, and back to the same address', async () => {
    expect(await gate('/dashboard/a?b=1', 'app-refresh=r')).toBe(
      'https://app.example/api/auth/refresh-and-return?next=%2Fdashboard%2Fa%3Fb%3D1',
    );
  });

  it('goes to the login page when there is nothing to refresh', async () => {
    expect(await gate('/account', '')).toBe('https://app.example/login?next=%2Faccount');
  });

  it('is shown as long as the access cookie is there', async () => {
    expect(await gate('/dashboard', 'app-token=t')).toBe('shown');
  });

  it('is not one that only begins like it', async () => {
    expect(await gate('/dashboards', '')).toBe('shown');
  });

  it('does not exist until pages are protected: this kit ships none', async () => {
    expect(await gate('/dashboard', '', '')).toBe('shown');
  });
});
