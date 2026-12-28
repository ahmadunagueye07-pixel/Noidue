// Le nom du déverrouillage biométrique, tel que le téléphone l'appelle :
// Face ID / Touch ID sur iPhone, l'impronta / il volto sur Android.
// Pur (sans module natif) : l'appelant passe les types lus par
// expo-local-authentication (1 impronta, 2 volto, 3 iride).

export type BiometricKind = 'face' | 'fingerprint' | 'iris' | 'none';

/**
 * On Android the system prompt asks for the strongest sensor, nearly always the
 * fingerprint: many phones also list a face unlock it will not accept.
 */
export function biometricKind(types: readonly number[], platform: string): BiometricKind {
  const order: readonly [number, BiometricKind][] =
    platform === 'ios'
      ? [
          [2, 'face'],
          [1, 'fingerprint'],
          [3, 'iris'],
        ]
      : [
          [1, 'fingerprint'],
          [2, 'face'],
          [3, 'iris'],
        ];
  return order.find(([t]) => types.includes(t))?.[1] ?? 'none';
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

/** While the sensor reads (« Face ID… » on the garden's card); Android says nothing of it. */
export function scanLine(kind: BiometricKind, platform: string): string {
  if (kind === 'none' || platform !== 'ios') return 'Un attimo…';
  return `${NAME.ios[kind]}…`;
}

/** Where the lock screen goes when the system prompt did not unlock. */
export type BiometricOutcome = 'pin' | 'idle' | 'fail';

export function afterBiometricError(error: string): BiometricOutcome {
  switch (error) {
    // « Usa il codice » in the prompt, too many tries, or no sensor any more.
    case 'user_fallback':
    case 'lockout':
    case 'not_enrolled':
    case 'not_available':
    case 'passcode_not_set':
      return 'pin';
    // The person cancelled, or the system took the screen: nothing failed.
    case 'user_cancel':
    case 'system_cancel':
    case 'app_cancel':
      return 'idle';
    default:
      return 'fail';
  }
}
