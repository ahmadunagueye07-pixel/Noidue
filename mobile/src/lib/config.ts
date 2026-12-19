// Adresse du serveur Noidue. En développement : le serveur local (pnpm dev).
// En production : EXPO_PUBLIC_API_URL est fixée au build (voir GUIDE.md).
import { Platform } from 'react-native';

const fallback = Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';

export const API_URL = process.env.EXPO_PUBLIC_API_URL || fallback;

/** Bouton « Accesso di prova » : uniquement en développement. */
export const DEV_LOGIN = __DEV__ || process.env.EXPO_PUBLIC_DEV_LOGIN === '1';

/** Identifiants OAuth Google (publics). Android utilise l'identifiant « Web ». */
export const GOOGLE_CLIENT_IDS = {
  ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  web: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
};
