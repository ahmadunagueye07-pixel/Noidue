// Où aller une fois connecté : une alerte reçue sur le téléphone ouvre sa
// page, et la connexion ne doit pas la faire oublier. L'adresse vient de
// l'extérieur : seules nos pages sont acceptées.

const PAGES = /^\/admin(\/abonnements|\/supervision(\?alerte=[A-Za-z0-9_-]{1,64})?)?$/;

export function safeNext(raw: string | null | undefined): string {
  return raw && PAGES.exec(raw)?.[0] === raw ? raw : '/admin';
}

/** Why the sign-in page shows up; the words are in `texts.ts`. */
export type SignInReason = 'refus' | 'expire' | 'panne' | 'ferme';

export function signInPath(here: string, reason?: SignInReason): string {
  const next = safeNext(here);
  const q = new URLSearchParams({
    ...(reason ? { motif: reason } : {}),
    ...(next === '/admin' ? {} : { suite: next }),
  });
  return `/admin/connexion${q.size > 0 ? `?${q}` : ''}`;
}
