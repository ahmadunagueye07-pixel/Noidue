// Quitter l'espace, supprimer son compte : cela ne se fait qu'une fois. Quand la
// réponse se perd en route, l'app regarde si c'est déjà fait, au lieu de laisser
// la personne devant une question à laquelle elle a déjà répondu.
import { ApiError, type Api } from './client';

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'UNKNOWN');

/** Fails only when I am still in: my partner may also have erased the space meanwhile. */
export async function leaveSpace(api: Pick<Api, 'get' | 'post'>): Promise<void> {
  try {
    await api.post<null>('/api/couple/leave');
  } catch (err) {
    const out = await api.get('/api/couple').then(
      () => false,
      (e: unknown) => codeOf(e) === 'NO_COUPLE',
    );
    if (!out) throw err;
  }
}

/** Fails unless the server says that the account is gone: an ended session is not enough. */
export async function eraseAccount(
  api: Pick<Api, 'get' | 'del'>,
  timeoutMs: number,
): Promise<void> {
  try {
    await api.del<null>('/api/me', { confirm: true }, { timeoutMs });
  } catch (err) {
    const gone =
      codeOf(err) === 'ACCOUNT_GONE' ||
      (await api.get('/api/me/profile').then(
        () => false,
        (e: unknown) => codeOf(e) === 'ACCOUNT_GONE',
      ));
    if (!gone) throw err;
  }
}
