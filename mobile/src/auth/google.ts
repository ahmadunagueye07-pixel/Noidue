// Connexion Google native (SDK officiel recommandé par Expo pour les stores).
// Renvoie un jeton d'identité que le serveur vérifie (/api/mobile/auth/google).
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import { GOOGLE_CLIENT_IDS } from '../lib/config';
import { googleSignInAvailable } from './google-config';

type GoogleModule = typeof import('@react-native-google-signin/google-signin');

const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const googleAvailable = googleSignInAvailable(Platform.OS, inExpoGo, GOOGLE_CLIENT_IDS);

export type GoogleResult =
  | { kind: 'token'; idToken: string }
  | { kind: 'cancelled' }
  | { kind: 'error'; code: string };

let mod: GoogleModule | null = null;

function load(): GoogleModule {
  if (mod) return mod;
  // Chargé seulement au moment du clic : le module natif est absent d'Expo Go.
  const m = require('@react-native-google-signin/google-signin') as GoogleModule;
  m.GoogleSignin.configure({
    // Le jeton est émis pour le client « Web » : c'est lui que le serveur vérifie
    // (GOOGLE_MOBILE_CLIENT_IDS).
    ...(GOOGLE_CLIENT_IDS.web ? { webClientId: GOOGLE_CLIENT_IDS.web } : {}),
    ...(Platform.OS === 'ios' && GOOGLE_CLIENT_IDS.ios
      ? { iosClientId: GOOGLE_CLIENT_IDS.ios }
      : {}),
  });
  mod = m;
  return m;
}

export async function googleIdToken(): Promise<GoogleResult> {
  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = load();
  try {
    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return { kind: 'cancelled' };
    const idToken = res.data.idToken;
    // Noidue garde sa propre session : on n'a pas besoin de rester connecté à
    // Google, et la prochaine fois la personne pourra choisir un autre compte.
    void GoogleSignin.signOut().catch(() => undefined);
    return idToken ? { kind: 'token', idToken } : { kind: 'error', code: 'GOOGLE_FAILED' };
  } catch (err) {
    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED || err.code === statusCodes.IN_PROGRESS) {
        return { kind: 'cancelled' };
      }
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        return { kind: 'error', code: 'PLAY_SERVICES' };
      }
    }
    return { kind: 'error', code: 'GOOGLE_FAILED' };
  }
}
