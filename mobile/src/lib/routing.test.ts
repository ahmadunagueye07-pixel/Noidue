import { describe, expect, it } from 'vitest';
import type { CoupleState } from '../api/types';
import { nextRoute } from './routing';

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
  it('onboarding fini mais plus de couple → Collega', () => {
    expect(nextRoute({ session: true, couple: null, onboardingDone: true })).toBe(
      '/inizio/collega',
    );
  });
});
