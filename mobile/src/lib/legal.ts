// Informativa privacy et termini : pages publiques du serveur Noidue
// (frontend/src/app/privacy, frontend/src/app/termini), ouvertes dans le navigateur.
import { Linking } from 'react-native';
import { API_URL } from './config';

export type LegalPage = 'privacy' | 'termini';

export function legalUrl(page: LegalPage): string {
  return `${API_URL.replace(/\/$/, '')}/${page}`;
}

export function openLegal(page: LegalPage): void {
  void Linking.openURL(legalUrl(page)).catch(() => undefined);
}
