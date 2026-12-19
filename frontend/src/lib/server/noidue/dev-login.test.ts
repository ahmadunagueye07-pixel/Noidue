import { describe, expect, it } from 'vitest';
import { devLogin, MIN_TEST_CODE, normalizeTestCode, testCodeMatches } from './dev-login';

const CODE = 'ROSA-7Q4K-M2XD';

describe('devLogin', () => {
  it('stays shut without the flag, everywhere', () => {
    expect(devLogin({ NODE_ENV: 'development' })).toEqual({ kind: 'off' });
    expect(
      devLogin({ NODE_ENV: 'production', VERCEL_ENV: 'preview', NOIDUE_DEV_LOGIN_CODE: CODE }),
    ).toEqual({ kind: 'off' });
  });

  it('is open in local development', () => {
    expect(devLogin({ NODE_ENV: 'development', NOIDUE_DEV_LOGIN: '1' })).toEqual({ kind: 'open' });
    expect(devLogin({ NODE_ENV: 'test', NOIDUE_DEV_LOGIN: '1' })).toEqual({ kind: 'open' });
  });

  it('asks for the code on a Vercel test server (preview)', () => {
    expect(
      devLogin({
        NODE_ENV: 'production',
        VERCEL_ENV: 'preview',
        NOIDUE_DEV_LOGIN: '1',
        NOIDUE_DEV_LOGIN_CODE: CODE,
      }),
    ).toEqual({ kind: 'code', code: 'ROSA7Q4KM2XD' });
  });

  it('a test server without a long enough code stays shut', () => {
    const base = { NODE_ENV: 'production', VERCEL_ENV: 'preview', NOIDUE_DEV_LOGIN: '1' } as const;
    expect(devLogin(base)).toEqual({ kind: 'off' });
    expect(devLogin({ ...base, NOIDUE_DEV_LOGIN_CODE: 'A-B-C-D-E-F-G-H-I-J-K' })).toEqual({
      kind: 'off',
    });
    expect('ABCDEFGHIJK'.length).toBeLessThan(MIN_TEST_CODE);
  });

  it('never on the real server, code or not', () => {
    const flag = { NOIDUE_DEV_LOGIN: '1', NOIDUE_DEV_LOGIN_CODE: CODE } as const;
    expect(devLogin({ ...flag, NODE_ENV: 'production', VERCEL_ENV: 'production' })).toEqual({
      kind: 'off',
    });
    // Production hosted elsewhere than Vercel.
    expect(devLogin({ ...flag, NODE_ENV: 'production' })).toEqual({ kind: 'off' });
  });
});

describe('testCodeMatches', () => {
  const expected = normalizeTestCode(CODE);

  it('accepts the code as typed on a phone: case, spaces and dashes ignored', () => {
    expect(testCodeMatches(expected, CODE)).toBe(true);
    expect(testCodeMatches(expected, 'rosa 7q4k m2xd')).toBe(true);
    expect(testCodeMatches(expected, ' ROSA7Q4KM2XD ')).toBe(true);
  });

  it('refuses a wrong, partial, empty or missing code', () => {
    expect(testCodeMatches(expected, 'ROSA-7Q4K-M2XE')).toBe(false);
    expect(testCodeMatches(expected, 'ROSA-7Q4K')).toBe(false);
    expect(testCodeMatches(expected, '')).toBe(false);
    expect(testCodeMatches(expected, undefined)).toBe(false);
    expect(testCodeMatches(expected, 42)).toBe(false);
  });
});
