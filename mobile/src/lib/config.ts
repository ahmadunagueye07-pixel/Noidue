// Adresse du serveur Noidue. En développement : le serveur local (pnpm dev).
// En production : EXPO_PUBLIC_API_URL est fixée au build (voir GUIDE.md).
import { Platform } from 'react-native';

const fallback = Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';

export const API_URL = process.env.EXPO_PUBLIC_API_URL || fallback;

/** Bouton « Accesso di prova » : en développement, ou dans une version de test
 * reliée au serveur de test en ligne (EXPO_PUBLIC_DEV_LOGIN=1 au build). */
export const DEV_LOGIN = __DEV__ || process.env.EXPO_PUBLIC_DEV_LOGIN === '1';

/** Version de test (pas le développement local) : le serveur de test demande
 * aussi le code de test, que seuls les testeurs connaissent. */
export const DEV_LOGIN_CODE = !__DEV__ && DEV_LOGIN;

/** Identifiants OAuth Google (publics). Android utilise l'identifiant « Web ». */
export const GOOGLE_CLIENT_IDS = {
  ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  web: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
};
