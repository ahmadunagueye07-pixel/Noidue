import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { config, proxy } from './proxy';

afterEach(() => vi.unstubAllEnvs());

describe('the one filter in front of the pages', () => {
  it('is alone: Next runs a single file, and silently ignores the others', () => {
    const root = join(import.meta.dirname, '..');
    for (const other of ['middleware.ts', 'proxy.ts', 'src/middleware.ts'])
      expect(existsSync(join(root, other)), other).toBe(false);
  });

  it('sees every page, and all of the administration, but not the API or the assets', () => {
    const sees = (path: string) =>
      unstable_doesMiddlewareMatch({ config, url: `https://noidue.example${path}` });
    for (const path of ['/', '/privacy', '/admin', '/admin/abonnements', '/admin/sw.js'])
      expect(sees(path), path).toBe(true);
    for (const path of [
      '/api/couple/today',
      '/_next/static/a.js',
      '/favicon.ico',
      '/noidue/icon-96.png',
    ])
      expect(sees(path), path).toBe(false);
  });

  it('leaves the other pages as they are', () => {
    for (const path of ['/', '/privacy', '/administration']) {
      const res = visit(path);
      expect(res.headers.get('x-middleware-next'), path).toBe('1');
      expect(res.headers.get('content-security-policy'), path).toBeNull();
    }
  });
});

const visit = (path: string, cookies = '') =>
  proxy(
    new NextRequest(
      `https://noidue.example${path}`,
      cookies ? { headers: { cookie: cookies } } : {},
    ),
  );
const SIGNED = 'noidue-admin=token';
const policy = (res: Response) =>
  Object.fromEntries(
    (res.headers.get('content-security-policy') ?? '')
      .split(';')
      .map((d) => d.trim().split(/ (.*)/) as [string, string]),
  );

describe('the administration, before any page', () => {
  it('sends whoever has no session to the sign-in page, and remembers where to go', () => {
    const to = (path: string, cookies?: string) => visit(path, cookies).headers.get('location');
    expect(to('/admin')).toBe('https://noidue.example/admin/connexion');
    expect(to('/admin/supervision?alerte=abc')).toBe(
      'https://noidue.example/admin/connexion?suite=%2Fadmin%2Fsupervision%3Falerte%3Dabc',
    );
    expect(to('/admin/abonnements', 'noidue-admin=')).toBe(
      'https://noidue.example/admin/connexion?suite=%2Fadmin%2Fabonnements',
    );
    expect(to('/admin/supervision', SIGNED)).toBeNull();
  });

  it('leaves the sign-in page and the files of the browser alone', () => {
    for (const path of ['/admin/connexion', '/admin/sw.js', '/admin/manifest.webmanifest'])
      expect(visit(path).headers.get('location'), path).toBeNull();
    // Only these: not what begins like them.
    expect(visit('/admin/connexion-autre').headers.get('location')).toContain('/admin/connexion');
  });

  it('runs our scripts and nothing else', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const res = visit('/admin', SIGNED);
    const csp = policy(res);
    const nonce = /'nonce-([A-Za-z0-9+/=]{20,})'/.exec(csp['script-src'] ?? '')?.[1];
    expect(csp).toEqual({
      'default-src': "'none'",
      'script-src': `'self' 'nonce-${nonce}' 'strict-dynamic'`,
      'style-src': `'self' 'nonce-${nonce}'`,
      'img-src': "'self' data:",
      'font-src': "'self'",
      'connect-src': "'self'",
      'manifest-src': "'self'",
      'worker-src': "'self'",
      'base-uri': "'none'",
      'form-action': "'self'",
      'frame-ancestors': "'none'",
    });
    // Next reads the nonce in the request to put it on its own scripts.
    expect(res.headers.get('x-middleware-request-content-security-policy')).toBe(
      res.headers.get('content-security-policy'),
    );
    expect(policy(visit('/admin', SIGNED))['script-src']).not.toBe(csp['script-src']);
  });

  it('only loosens for the development server', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const csp = policy(visit('/admin', SIGNED));
    expect(csp['script-src']).toContain("'unsafe-eval'");
    expect(csp['style-src']).toBe("'self' 'unsafe-inline'");
    vi.stubEnv('NODE_ENV', 'production');
    expect(visit('/admin', SIGNED).headers.get('content-security-policy')).not.toContain('unsafe');
  });

  it('is never kept, indexed, or named to another site', () => {
    for (const res of [visit('/admin', SIGNED), visit('/admin'), visit('/admin/connexion')]) {
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
      expect(res.headers.get('referrer-policy')).toBe('same-origin');
      expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    }
  });
});
