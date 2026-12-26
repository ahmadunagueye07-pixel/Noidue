// Configuration de l'app au moment du build : complète app.json avec ce qui
// dépend des comptes (identifiant Google iOS, fichier Firebase pour les
// notifications Android). Les valeurs viennent des variables d'environnement
// EAS — voir STORES.md. Sans elles, l'app se construit quand même.
// Aussi : la deuxième copie de l'app de test (withSecondCopy, GUIDE.md).
import type { ConfigContext, ExpoConfig } from 'expo/config';

const GOOGLE_SIGNIN = '@react-native-google-signin/google-signin';

type Env = Record<string, string | undefined>;

/** « 123-abc.apps.googleusercontent.com » → « com.googleusercontent.apps.123-abc » */
export function iosUrlScheme(iosClientId: string | undefined): string | null {
  const m = /^([\w-]+)\.apps\.googleusercontent\.com$/.exec((iosClientId ?? '').trim());
  return m ? `com.googleusercontent.apps.${m[1]}` : null;
}

export function withBuildSettings(config: ExpoConfig, env: Env): ExpoConfig {
  // Sans options, le plugin Google passe en mode Firebase : on ne l'ajoute
  // que lorsque l'identifiant iOS est connu.
  const plugins = (config.plugins ?? []).filter(
    (p) => (Array.isArray(p) ? p[0] : p) !== GOOGLE_SIGNIN,
  );
  const scheme = iosUrlScheme(env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  if (scheme) plugins.push([GOOGLE_SIGNIN, { iosUrlScheme: scheme }]);

  const googleServicesFile = env.GOOGLE_SERVICES_JSON;
  return {
    ...config,
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
    plugins,
  };
}

/** Deuxième copie de l'app de test (profil EAS « preview-second ») : un autre
 * nom et un autre identifiant, pour l'installer à côté de la première sur le
 * même téléphone et y jouer le partenaire. Jamais pour les stores. */
export const SECOND_COPY = {
  name: 'Noidue 2',
  id: 'app.noidue.test2',
  iconBackground: '#E3ECE4',
} as const;

export function withSecondCopy(config: ExpoConfig, env: Env): ExpoConfig {
  if (env.NOIDUE_SECOND_COPY !== '1') return config;
  if (env.EAS_BUILD_PROFILE === 'production') {
    throw new Error('NOIDUE_SECOND_COPY : versions de test seulement, jamais pour les stores.');
  }
  // Le fichier Firebase de la vraie app ne connaît que son identifiant : Gradle
  // refuserait le build. La copie se passe des notifications.
  const android = { ...config.android };
  delete android.googleServicesFile;
  return {
    ...config,
    name: SECOND_COPY.name,
    ios: { ...config.ios, bundleIdentifier: SECOND_COPY.id },
    android: {
      ...android,
      package: SECOND_COPY.id,
      adaptiveIcon: {
        ...config.android?.adaptiveIcon,
        backgroundColor: SECOND_COPY.iconBackground,
      },
    },
  };
}

export default ({ config }: ConfigContext): ExpoConfig =>
  withSecondCopy(withBuildSettings(config as ExpoConfig, process.env), process.env);
