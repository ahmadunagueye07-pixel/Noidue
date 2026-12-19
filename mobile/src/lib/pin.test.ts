import { describe, expect, it } from 'vitest';
import { isValidPin, pauseLeft, pinDigestInput, pinPolicy } from './pin';

describe('backup code', () => {
  it('four digits, nothing else', () => {
    expect(isValidPin('0427')).toBe(true);
    for (const bad of ['123', '12345', '12a4', ' 1234', '']) expect(isValidPin(bad)).toBe(false);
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
  it('the salt changes what is stored', () => {
    expect(pinDigestInput('1234', 'a')).not.toBe(pinDigestInput('1234', 'b'));
    expect(pinDigestInput('1234', 'a')).not.toContain('1234a');
  });
});
