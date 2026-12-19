// Configuration de l'app au moment du build : complète app.json avec ce qui
// dépend des comptes (identifiant Google iOS, fichier Firebase pour les
// notifications Android). Les valeurs viennent des variables d'environnement
// EAS — voir STORES.md. Sans elles, l'app se construit quand même.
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

export default ({ config }: ConfigContext): ExpoConfig =>
  withBuildSettings(config as ExpoConfig, process.env);
