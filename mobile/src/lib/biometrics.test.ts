import { describe, expect, it } from 'vitest';
import { afterBiometricError, biometricCopy, biometricKind, scanLine } from './biometrics';

describe('biometricKind', () => {
  // expo-local-authentication: 1 fingerprint, 2 face, 3 iris.
  it('iPhone: face first, then fingerprint, then iris', () => {
    expect(biometricKind([1, 2], 'ios')).toBe('face');
    expect(biometricKind([1], 'ios')).toBe('fingerprint');
    expect(biometricKind([3], 'ios')).toBe('iris');
    expect(biometricKind([], 'ios')).toBe('none');
  });
  // Android often lists a face unlock too weak for the prompt: the prompt then
  // asks for the fingerprint, so the screen must name the fingerprint.
  it('Android: the fingerprint first', () => {
    expect(biometricKind([1, 2], 'android')).toBe('fingerprint');
    expect(biometricKind([2, 3], 'android')).toBe('face');
    expect(biometricKind([3], 'android')).toBe('iris');
    expect(biometricKind([], 'android')).toBe('none');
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

describe('scanLine', () => {
  it('iPhone: the sensor by its name, as on the garden card', () => {
    expect(scanLine('face', 'ios')).toBe('Face ID…');
    expect(scanLine('fingerprint', 'ios')).toBe('Touch ID…');
  });

  it('Android, or no sensor: a calm « Un attimo… »', () => {
    expect(scanLine('face', 'android')).toBe('Un attimo…');
    expect(scanLine('fingerprint', 'android')).toBe('Un attimo…');
    expect(scanLine('none', 'ios')).toBe('Un attimo…');
  });
});

describe('afterBiometricError', () => {
  it('the person asks for the code, or the sensor is out: the code pad', () => {
    for (const e of [
      'user_fallback',
      'lockout',
      'not_enrolled',
      'not_available',
      'passcode_not_set',
    ])
      expect(afterBiometricError(e)).toBe('pin');
  });
  it('a cancel is not a failure: back to the quiet screen', () => {
    for (const e of ['user_cancel', 'system_cancel', 'app_cancel'])
      expect(afterBiometricError(e)).toBe('idle');
  });
  it('anything else: « Riconoscimento non riuscito »', () => {
    for (const e of ['authentication_failed', 'timeout', 'unable_to_process', 'unknown', 'xyz'])
      expect(afterBiometricError(e)).toBe('fail');
  });
});
