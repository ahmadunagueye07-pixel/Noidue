import { describe, expect, it } from 'vitest';
import { safeNext, signInPath } from './next-page';

describe('where to go once inside', () => {
  it('is a page of the administration', () => {
    for (const page of [
      '/admin',
      '/admin/abonnements',
      '/admin/supervision',
      '/admin/supervision?alerte=cm5abc-1',
    ])
      expect(safeNext(page)).toBe(page);
  });

  it('is never another site, nor a page that would loop', () => {
    for (const bad of [
      null,
      '',
      'https://example.com/admin',
      '//example.com/admin',
      '/\\example.com',
      '/admin@example.com',
      '/admin/../api/me',
      '/admin/connexion',
      '/admin/supervision?alerte=<script>',
      '/admin/supervision?alerte=a&x=//b',
      'javascript:alert(1)',
      '/admin\n',
    ])
      expect(safeNext(bad), String(bad)).toBe('/admin');
  });

  it('is written in the address of the sign-in page', () => {
    expect(signInPath('/admin')).toBe('/admin/connexion');
    expect(signInPath('/admin/supervision?alerte=a1', 'ferme')).toBe(
      '/admin/connexion?motif=ferme&suite=%2Fadmin%2Fsupervision%3Falerte%3Da1',
    );
    expect(signInPath('/admin/ailleurs', 'ferme')).toBe('/admin/connexion?motif=ferme');
  });
});
