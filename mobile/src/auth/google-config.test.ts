import { describe, expect, it } from 'vitest';
import type { ExpoConfig } from 'expo/config';
import { SECOND_COPY, iosUrlScheme, withBuildSettings, withSecondCopy } from '../../app.config';
import eas from '../../eas.json';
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

describe('app.config : deuxième copie de test (« Noidue 2 »)', () => {
  const base: ExpoConfig = {
    name: 'Noidue',
    slug: 'noidue',
    scheme: 'noidue',
    ios: { bundleIdentifier: 'app.noidue', supportsTablet: false },
    android: {
      package: 'app.noidue',
      adaptiveIcon: { backgroundColor: '#FDF7EE', foregroundImage: './fg.png' },
    },
  };

  it('sans la variable, l’app normale reste inchangée', () => {
    expect(withSecondCopy(base, {})).toBe(base);
    expect(withSecondCopy(base, { NOIDUE_SECOND_COPY: '0' })).toBe(base);
  });

  it('avec : autre nom, autre identifiant, même icône sur un autre fond', () => {
    const cfg = withSecondCopy(base, {
      NOIDUE_SECOND_COPY: '1',
      EAS_BUILD_PROFILE: 'preview-second',
    });
    expect(cfg.name).toBe('Noidue 2');
    expect(cfg.android?.package).toBe('app.noidue.test2');
    expect(cfg.ios).toEqual({ bundleIdentifier: 'app.noidue.test2', supportsTablet: false });
    expect(cfg.android?.adaptiveIcon).toEqual({
      backgroundColor: SECOND_COPY.iconBackground,
      foregroundImage: './fg.png',
    });
    // Même projet Expo et mêmes liens noidue:// (Android demande quelle app ouvrir).
    expect(cfg.slug).toBe('noidue');
    expect(cfg.scheme).toBe('noidue');
    expect(SECOND_COPY.id).not.toBe(base.android?.package);
  });

  it('sans le fichier Firebase de la vraie app (Gradle le refuserait)', () => {
    const withFirebase = withBuildSettings(base, { GOOGLE_SERVICES_JSON: '/tmp/gs.json' });
    expect(withFirebase.android?.googleServicesFile).toBe('/tmp/gs.json');
    const cfg = withSecondCopy(withFirebase, { NOIDUE_SECOND_COPY: '1' });
    expect(cfg.android).not.toHaveProperty('googleServicesFile');
    expect(cfg.android?.package).toBe('app.noidue.test2');
  });

  it('jamais pour les stores', () => {
    expect(() =>
      withSecondCopy(base, { NOIDUE_SECOND_COPY: '1', EAS_BUILD_PROFILE: 'production' }),
    ).toThrow(/jamais pour les stores/);
  });

  it('seul le profil EAS « preview-second » la demande, en version de test', () => {
    const profiles = eas.build as Record<
      string,
      { env?: Record<string, string>; extends?: string }
    >;
    const asking = Object.keys(profiles).filter((n) => profiles[n]?.env?.NOIDUE_SECOND_COPY);
    expect(asking).toEqual(['preview-second']);
    expect(profiles['preview-second']?.extends).toBe('preview');
  });
});
