import { describe, expect, it } from 'vitest';
import { adminReady, isAdminEmail, stageOf, TEST_ADMIN_EMAIL, testDoor } from './entry';

const KEY = Buffer.alloc(32, 7).toString('base64');
const CODE = 'PROVA-ADMIN-2026';
const PREVIEW = {
  NODE_ENV: 'production',
  VERCEL_ENV: 'preview',
  NOIDUE_ADMIN_TEST_CODE: CODE,
} as const;

describe('testDoor: the way in without Google', () => {
  it('on a test server, with its own code', () => {
    expect(testDoor(PREVIEW)).toEqual({ kind: 'code', code: 'PROVAADMIN2026' });
  });

  it('never on a production deployment, whatever is set', () => {
    expect(
      testDoor({ ...PREVIEW, VERCEL_ENV: 'production', NOIDUE_DEV_LOGIN: '1' } as never),
    ).toEqual({ kind: 'off' });
    // A built server outside Vercel is somebody's real server.
    expect(
      testDoor({
        NODE_ENV: 'production',
        NOIDUE_ADMIN_TEST_CODE: CODE,
        NOIDUE_DEV_LOGIN: '1',
      } as never),
    ).toEqual({ kind: 'off' });
  });

  it('stays shut with a code that can be guessed', () => {
    expect(testDoor({ ...PREVIEW, NOIDUE_ADMIN_TEST_CODE: 'PROVA-2026' })).toEqual({ kind: 'off' });
    expect(testDoor({ ...PREVIEW, NOIDUE_ADMIN_TEST_CODE: '' })).toEqual({ kind: 'off' });
  });

  it('stays shut when the code is the one given to the testers of the app', () => {
    expect(testDoor({ ...PREVIEW, NOIDUE_DEV_LOGIN_CODE: 'prova admin 2026' } as never)).toEqual({
      kind: 'off',
    });
  });

  it('is open on the developer machine only when the test sign-in is on', () => {
    expect(testDoor({ NODE_ENV: 'development', NOIDUE_DEV_LOGIN: '1' } as never)).toEqual({
      kind: 'open',
    });
    expect(testDoor({ NODE_ENV: 'development' })).toEqual({ kind: 'off' });
  });
});

describe('isAdminEmail', () => {
  const env = {
    NODE_ENV: 'production',
    NOIDUE_ADMIN_EMAILS: ' Porteur@Example.com , second@example.com,',
  } as const;

  it('knows the addresses of the configuration, whatever the case', () => {
    expect(isAdminEmail('porteur@example.com', env)).toBe(true);
    expect(isAdminEmail('SECOND@example.com', env)).toBe(true);
  });

  it('refuses everybody else, and everybody when the list is empty', () => {
    expect(isAdminEmail('third@example.com', env)).toBe(false);
    expect(isAdminEmail('', env)).toBe(false);
    expect(isAdminEmail('', { NODE_ENV: 'production' })).toBe(false);
    expect(isAdminEmail('porteur@example.com', { NODE_ENV: 'production' })).toBe(false);
  });

  it('the test address counts only where the test door exists', () => {
    expect(isAdminEmail(TEST_ADMIN_EMAIL, PREVIEW)).toBe(true);
    expect(isAdminEmail(TEST_ADMIN_EMAIL, { ...PREVIEW, VERCEL_ENV: 'production' } as never)).toBe(
      false,
    );
  });
});

describe('adminReady', () => {
  it('needs the key that encrypts the second step', () => {
    expect(adminReady({ NODE_ENV: 'production', NOIDUE_DATA_KEY: KEY } as never)).toBe(true);
    expect(adminReady({ NODE_ENV: 'production' })).toBe(false);
    expect(adminReady({ NODE_ENV: 'production', NOIDUE_DATA_KEY: 'court' } as never)).toBe(false);
  });
});

describe('stageOf: what this server is, and what the switch does', () => {
  it('is what the configuration says', () => {
    const beta = stageOf({
      NODE_ENV: 'production',
      VERCEL_ENV: 'production',
      NOIDUE_STAGE: 'beta',
    });
    expect(beta).toMatchObject({ stage: 'beta', trial: false });
    expect(
      stageOf({ NODE_ENV: 'production', VERCEL_ENV: 'production', NOIDUE_STAGE: 'production' }),
    ).toMatchObject({ stage: 'production', trial: false });
  });

  it('is production by default on the real deployment, beta everywhere else', () => {
    expect(stageOf({ NODE_ENV: 'production', VERCEL_ENV: 'production' }).stage).toBe('production');
    expect(stageOf({ NODE_ENV: 'production', VERCEL_ENV: 'preview' }).stage).toBe('beta');
    expect(stageOf({ NODE_ENV: 'development' }).stage).toBe('beta');
  });

  it('a trial server shows either view on the same accounts, and says so', () => {
    const env = { NODE_ENV: 'production', VERCEL_ENV: 'preview' } as const;
    expect(stageOf(env, 'production')).toEqual({
      stage: 'production',
      trial: true,
      otherUrl: null,
    });
    expect(stageOf(env, 'beta').stage).toBe('beta');
    expect(stageOf(env, 'nonsense').stage).toBe('beta');
  });

  it('a real server never pretends to be the other one', () => {
    const env = {
      NODE_ENV: 'production',
      VERCEL_ENV: 'production',
      NOIDUE_ADMIN_OTHER_URL: 'https://beta.example.com/',
    } as const;
    expect(stageOf(env, 'beta')).toEqual({
      stage: 'production',
      trial: false,
      otherUrl: 'https://beta.example.com/admin',
    });
  });

  it('only a real web address leads to the other server', () => {
    for (const url of ['javascript:alert(1)', 'http://beta.example.com', 'beta', ''])
      expect(
        stageOf({
          NODE_ENV: 'production',
          VERCEL_ENV: 'production',
          NOIDUE_ADMIN_OTHER_URL: url,
        } as never).otherUrl,
      ).toBeNull();
  });
});
