import { describe, expect, it } from 'vitest';
import { biometricCopy, biometricKind } from './biometrics';

describe('biometricKind', () => {
  // expo-local-authentication: 1 fingerprint, 2 face, 3 iris.
  it('face first, then fingerprint, then iris', () => {
    expect(biometricKind([1, 2])).toBe('face');
    expect(biometricKind([1])).toBe('fingerprint');
    expect(biometricKind([3])).toBe('iris');
    expect(biometricKind([])).toBe('none');
  });
});

describe('biometricCopy', () => {
  it('iPhone: the names Apple uses', () => {
    expect(biometricCopy('face', 'ios')).toEqual({
      title: 'Blocco con Face ID',
      unlock: 'Sblocca con Face ID',
      retry: 'Riprova con Face ID',
      use: 'Usa Face ID',
    });
    expect(biometricCopy('fingerprint', 'ios').title).toBe('Blocco con Touch ID');
  });
  it('Android: plain words, with their article', () => {
    expect(biometricCopy('fingerprint', 'android')).toEqual({
      title: "Blocco con l'impronta",
      unlock: "Sblocca con l'impronta",
      retry: "Riprova con l'impronta",
      use: "Usa l'impronta",
    });
    expect(biometricCopy('face', 'android').unlock).toBe('Sblocca con il volto');
  });
  it('no biometrics: the code alone', () => {
    expect(biometricCopy('none', 'ios')).toEqual({
      title: 'Blocco con codice',
      unlock: null,
      retry: null,
      use: null,
    });
  });
});
