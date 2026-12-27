import { describe, expect, it } from 'vitest';
import {
  fromBase32,
  matchingStep,
  newSecret,
  otpauthUrl,
  spacedSecret,
  stepOf,
  toBase32,
  totpAt,
} from './totp';

// RFC 6238, annexe B : secret « 12345678901234567890 », SHA-1. La norme donne
// 8 chiffres ; un code à 6 chiffres en est la fin.
const RFC = toBase32(Buffer.from('12345678901234567890', 'ascii'));

describe('TOTP (RFC 6238)', () => {
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('at %i seconds the code is %s', (seconds, code) => {
    expect(totpAt(RFC, stepOf(new Date(seconds * 1000)))).toBe(code);
  });

  // RFC 4648, section 10.
  it.each([
    ['f', 'MY'],
    ['fo', 'MZXQ'],
    ['foo', 'MZXW6'],
    ['foob', 'MZXW6YQ'],
    ['fooba', 'MZXW6YTB'],
    ['foobar', 'MZXW6YTBOI'],
  ])('base32 of %s is %s, and back', (text, b32) => {
    expect(toBase32(Buffer.from(text))).toBe(b32);
    expect(fromBase32(b32).toString()).toBe(text);
  });
});

describe('matchingStep', () => {
  const now = new Date('2026-12-27T20:00:10Z');
  const step = stepOf(now);

  it.each([-1, 0, 1])('accepts the code of the step %i away', (away) => {
    expect(matchingStep(RFC, totpAt(RFC, step + away), now)).toBe(step + away);
  });

  it.each([-2, 2])('refuses the code of the step %i away', (away) => {
    expect(matchingStep(RFC, totpAt(RFC, step + away), now)).toBeNull();
  });

  it('refuses anything that is not six digits', () => {
    for (const code of ['', '12345', '1234567', 'abcdef', '12 34 56', '１２３４５６'])
      expect(matchingStep(RFC, code, now)).toBeNull();
  });
});

describe('a new key', () => {
  it('has 160 bits and never repeats', () => {
    const [a, b] = [newSecret(), newSecret()];
    expect(fromBase32(a)).toHaveLength(20);
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(a).not.toBe(b);
  });

  it('reads in groups of four when it is typed by hand', () => {
    expect(spacedSecret('ABCDEFGHIJKLMNOP')).toBe('ABCD EFGH IJKL MNOP');
  });

  it('opens an authenticator app under the name of Noidue', () => {
    const url = new URL(otpauthUrl(RFC, 'giulia@example.com'));
    expect(url.protocol).toBe('otpauth:');
    expect(url.host).toBe('totp');
    expect(decodeURIComponent(url.pathname)).toBe('/Noidue:giulia@example.com');
    expect(url.searchParams.get('secret')).toBe(RFC);
    expect(url.searchParams.get('issuer')).toBe('Noidue');
  });
});
