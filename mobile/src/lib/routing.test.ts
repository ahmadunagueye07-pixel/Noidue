import { describe, expect, it } from 'vitest';
import type { CoupleState } from '../api/types';
import { entryWithPush, nextRoute } from './routing';

const couple = (status: CoupleState['status']) => ({ status }) as CoupleState;

describe('nextRoute', () => {
  it('sans session → Accedi', () => {
    expect(nextRoute({ session: false, couple: null, onboardingDone: false })).toBe(
      '/inizio/accedi',
    );
  });
  it('connecté sans couple → Collega', () => {
    expect(nextRoute({ session: true, couple: null, onboardingDone: false })).toBe(
      '/inizio/collega',
    );
  });
  it('couple en attente, onboarding pas fini → Collega (attente)', () => {
    expect(nextRoute({ session: true, couple: couple('WAITING'), onboardingDone: false })).toBe(
      '/inizio/collega',
    );
  });
  it('couple complet, onboarding pas fini → Progetti', () => {
    expect(nextRoute({ session: true, couple: couple('COMPLETE'), onboardingDone: false })).toBe(
      '/inizio/progetti',
    );
  });
  it('onboarding fini → Oggi', () => {
    expect(nextRoute({ session: true, couple: couple('COMPLETE'), onboardingDone: true })).toBe(
      '/(tabs)/oggi',
    );
    expect(nextRoute({ session: true, couple: couple('WAITING'), onboardingDone: true })).toBe(
      '/(tabs)/oggi',
    );
  });
  it("l'autre est parti : l'espace fermé passe avant tout le reste", () => {
    const closed = {
      status: 'WAITING',
      closed: { at: '2026-12-01T10:00:00.000Z', formerMemberName: 'Marco' },
    } as CoupleState;
    expect(nextRoute({ session: true, couple: closed, onboardingDone: true })).toBe(
      '/spazio-chiuso',
    );
    expect(nextRoute({ session: true, couple: closed, onboardingDone: false })).toBe(
      '/spazio-chiuso',
    );
    // Une notification touchée n'ouvre pas les onglets d'un espace fermé.
    expect(entryWithPush('/spazio-chiuso', '/(tabs)/domanda')).toBe('/spazio-chiuso');
  });
  it('onboarding fini mais plus de couple → Collega', () => {
    expect(nextRoute({ session: true, couple: null, onboardingDone: true })).toBe(
      '/inizio/collega',
    );
  });

  it('notification touchée app fermée → son écran, si on va vers les onglets', () => {
    expect(entryWithPush('/(tabs)/oggi', '/(tabs)/domanda')).toBe('/(tabs)/domanda');
    expect(entryWithPush('/(tabs)/oggi', '/frase')).toBe('/frase');
    expect(entryWithPush('/(tabs)/oggi', null)).toBe('/(tabs)/oggi');
    // Pas encore d'espace complet : l'accueil garde la main.
    expect(entryWithPush('/inizio/collega', '/(tabs)/domanda')).toBe('/inizio/collega');
  });
});
