import { describe, expect, it } from 'vitest';
import { isValidPin, isWeakPin, pauseLeft, pinDigestInput, pinNotice, pinPolicy } from './pin';

describe('backup code', () => {
  it('four digits, nothing else', () => {
    expect(isValidPin('0427')).toBe(true);
    for (const bad of ['123', '12345', '12a4', ' 1234', '', '١٢٣٤'])
      expect(isValidPin(bad)).toBe(false);
  });
  it('refuses the codes anyone would try first', () => {
    for (const weak of ['0000', '1111', '9999', '1234', '0123', '6789', '9876', '3210'])
      expect(isWeakPin(weak)).toBe(true);
    for (const ok of ['0427', '1357', '8264', '1123', '2024']) expect(isWeakPin(ok)).toBe(false);
  });
  it('5 wrong codes: one minute of calm; 10: sign in again', () => {
    expect(pinPolicy(0)).toEqual({ waitMs: 0, signOut: false });
    expect(pinPolicy(4)).toEqual({ waitMs: 0, signOut: false });
    expect(pinPolicy(5)).toEqual({ waitMs: 60_000, signOut: false });
    expect(pinPolicy(9)).toEqual({ waitMs: 60_000, signOut: false });
    expect(pinPolicy(10)).toEqual({ waitMs: 0, signOut: true });
  });
  it('counts the pause down in seconds', () => {
    expect(pauseLeft(1_000_000, 5, 1_000_000)).toBe(60);
    expect(pauseLeft(1_000_000, 5, 1_018_500)).toBe(42);
    expect(pauseLeft(1_000_000, 5, 1_060_000)).toBe(0);
    expect(pauseLeft(1_000_000, 3, 1_000_000)).toBe(0);
  });
  it('a clock set back never stretches the pause beyond one minute', () => {
    expect(pauseLeft(1_000_000, 5, 400_000)).toBe(60);
  });
  it('the salt changes what is stored', () => {
    expect(pinDigestInput('1234', 'a')).not.toBe(pinDigestInput('1234', 'b'));
    expect(pinDigestInput('1234', 'a')).not.toContain('1234a');
  });
});

describe('pinNotice', () => {
  it('nothing to say before a wrong code', () => {
    expect(pinNotice(0, 0, false)).toBeNull();
    expect(pinNotice(2, 0, false)).toBeNull();
  });
  it('a wrong code: calm words', () => {
    expect(pinNotice(1, 0, true)).toBe('Codice non corretto. Riprova con calma.');
  });
  it('during the pause, the seconds left', () => {
    expect(pinNotice(5, 42, true)).toBe('Troppi tentativi. Riprova tra 42 secondi.');
    expect(pinNotice(6, 1, false)).toBe('Troppi tentativi. Riprova tra 1 secondo.');
  });
  it('warns before the last attempts, even after a restart', () => {
    expect(pinNotice(7, 0, false)).toBe('Ancora 3 tentativi, poi dovrai accedere di nuovo.');
    expect(pinNotice(8, 0, true)).toBe('Ancora 2 tentativi, poi dovrai accedere di nuovo.');
    expect(pinNotice(9, 0, false)).toBe('Ancora un tentativo, poi dovrai accedere di nuovo.');
  });
});
