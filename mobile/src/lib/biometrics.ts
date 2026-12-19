// Le nom du déverrouillage biométrique, tel que le téléphone l'appelle :
// Face ID / Touch ID sur iPhone, l'impronta / il volto sur Android.
// Pur (sans module natif) : l'appelant passe les types lus par
// expo-local-authentication (1 impronta, 2 volto, 3 iride).

export type BiometricKind = 'face' | 'fingerprint' | 'iris' | 'none';

export function biometricKind(types: readonly number[]): BiometricKind {
  if (types.includes(2)) return 'face';
  if (types.includes(1)) return 'fingerprint';
  if (types.includes(3)) return 'iris';
  return 'none';
}

export interface BiometricCopy {
  /** The setting row: « Blocco con Face ID ». */
  title: string;
  /** null when the phone has no biometrics: the code alone. */
  unlock: string | null;
  retry: string | null;
  use: string | null;
}

const NAME: Record<'ios' | 'other', Record<Exclude<BiometricKind, 'none'>, string>> = {
  ios: { face: 'Face ID', fingerprint: 'Touch ID', iris: 'Face ID' },
  other: { face: 'il volto', fingerprint: "l'impronta", iris: "l'iride" },
};

export function biometricCopy(kind: BiometricKind, platform: string): BiometricCopy {
  if (kind === 'none') return { title: 'Blocco con codice', unlock: null, retry: null, use: null };
  const name = NAME[platform === 'ios' ? 'ios' : 'other'][kind];
  return {
    title: `Blocco con ${name}`,
    unlock: `Sblocca con ${name}`,
    retry: `Riprova con ${name}`,
    use: `Usa ${name}`,
  };
}
