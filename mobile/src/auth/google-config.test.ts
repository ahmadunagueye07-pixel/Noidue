import { describe, expect, it } from 'vitest';
import { iosUrlScheme, withBuildSettings } from '../../app.config';
import { googleSignInAvailable } from './google-config';

describe('googleSignInAvailable', () => {
  const ids = {
    ios: 'ios-id.apps.googleusercontent.com',
    web: 'web-id.apps.googleusercontent.com',
  };

  it('Android : il suffit de l’identifiant Web', () => {
    expect(googleSignInAvailable('android', false, { web: ids.web })).toBe(true);
    expect(googleSignInAvailable('android', false, { ios: ids.ios })).toBe(false);
  });

  it('iPhone : il faut l’identifiant iOS', () => {
    expect(googleSignInAvailable('ios', false, ids)).toBe(true);
    expect(googleSignInAvailable('ios', false, { web: ids.web })).toBe(false);
  });

  it('jamais dans Expo Go ni sur le web', () => {
    expect(googleSignInAvailable('ios', true, ids)).toBe(false);
    expect(googleSignInAvailable('android', true, ids)).toBe(false);
    expect(googleSignInAvailable('web', false, ids)).toBe(false);
  });
});

describe('app.config', () => {
  const base = {
    name: 'Noidue',
    slug: 'noidue',
    android: { package: 'app.noidue' },
    plugins: ['expo-router', '@react-native-google-signin/google-signin'],
  };

  it('transforme l’identifiant iOS en schéma d’URL', () => {
    expect(iosUrlScheme('123-abc.apps.googleusercontent.com')).toBe(
      'com.googleusercontent.apps.123-abc',
    );
    expect(iosUrlScheme(' 123-abc.apps.googleusercontent.com ')).toBe(
      'com.googleusercontent.apps.123-abc',
    );
    expect(iosUrlScheme('n’importe quoi')).toBeNull();
    expect(iosUrlScheme(undefined)).toBeNull();
  });

  it('branche Google sur iPhone quand l’identifiant iOS est fourni', () => {
    const cfg = withBuildSettings(base, {
      EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: '123-abc.apps.googleusercontent.com',
    });
    expect(cfg.plugins).toEqual([
      'expo-router',
      [
        '@react-native-google-signin/google-signin',
        { iosUrlScheme: 'com.googleusercontent.apps.123-abc' },
      ],
    ]);
  });

  it('sans identifiant iOS, pas de plugin Google (sinon il réclame Firebase)', () => {
    const cfg = withBuildSettings(base, {});
    expect(cfg.plugins).toEqual(['expo-router']);
    expect(cfg.android).toEqual({ package: 'app.noidue' });
  });

  it('ajoute le fichier Firebase Android (notifications) quand EAS le fournit', () => {
    const cfg = withBuildSettings(base, { GOOGLE_SERVICES_JSON: '/tmp/google-services.json' });
    expect(cfg.android).toEqual({
      package: 'app.noidue',
      googleServicesFile: '/tmp/google-services.json',
    });
  });
});
