// Quand montrer « Continua con Google » — logique pure, testée.
// Le SDK Google natif n'existe ni dans Expo Go ni sur le web : le bouton
// n'apparaît que dans les vraies builds (EAS) dont les identifiants sont fournis.
export type GoogleIds = { ios?: string | undefined; web?: string | undefined };

export function googleSignInAvailable(
  platform: string,
  inExpoGo: boolean,
  ids: GoogleIds,
): boolean {
  if (inExpoGo) return false;
  // Android : le SDK demande l'identifiant « Web » ; le client Android (SHA-1)
  // existe seulement dans la console Google.
  if (platform === 'android') return !!ids.web;
  if (platform === 'ios') return !!ids.ios;
  return false;
}
