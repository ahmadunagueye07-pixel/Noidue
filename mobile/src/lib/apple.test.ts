import { describe, expect, it } from 'vitest';
import { appleSignInBody } from './apple';

describe('appleSignInBody', () => {
  it('sends the authorization code, so the account deletion can revoke Apple', () => {
    expect(
      appleSignInBody({
        identityToken: 'id.jwt',
        authorizationCode: 'c0de',
        fullName: { givenName: ' Giulia ' },
      }),
    ).toEqual({ idToken: 'id.jwt', firstName: 'Giulia', authorizationCode: 'c0de' });
  });

  it('leaves out what Apple did not give (the name comes only the first time)', () => {
    expect(
      appleSignInBody({ identityToken: 'id.jwt', authorizationCode: null, fullName: null }),
    ).toEqual({ idToken: 'id.jwt' });
    expect(
      appleSignInBody({
        identityToken: 'id.jwt',
        authorizationCode: '',
        fullName: { givenName: '  ' },
      }),
    ).toEqual({ idToken: 'id.jwt' });
  });

  it('keeps the first name within what the server accepts', () => {
    const body = appleSignInBody({
      identityToken: 'id.jwt',
      authorizationCode: null,
      fullName: { givenName: 'x'.repeat(60) },
    });
    expect(body?.firstName).toHaveLength(40);
  });

  it('sends nothing without an identity token', () => {
    expect(
      appleSignInBody({ identityToken: null, authorizationCode: 'c0de', fullName: null }),
    ).toBeNull();
  });
});
