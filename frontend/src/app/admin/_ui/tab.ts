// Ce que l'onglet retient entre la connexion et la page qui s'ouvre ensuite.
// Un navigateur peut refuser de retenir quoi que ce soit : on s'en passe.

/** « Connexion réussie. » is said by the page that opens. */
export const ENTERED = 'noidue-admin-entered';
/** The page asked for before signing in: it survives the trip to Google. */
export const NEXT = 'noidue-admin-next';

export function remember(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // The dashboard opens instead.
  }
}

/** Once: what was kept is forgotten. */
export function recall(key: string): string | null {
  try {
    const value = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return value;
  } catch {
    return null;
  }
}
