// Client HTTP de Noidue : Bearer + CSRF mobile, un seul refresh partagé sur
// 401, erreurs typées (ApiError.code) — l'écran choisit son message via
// messageFor(code), jamais via le texte brut du serveur.
import type { MobileSession, Tokens } from './types';

export interface TokenStorage {
  get(): Promise<Tokens | null>;
  set(t: Tokens): Promise<void>;
  clear(): Promise<void>;
}

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

export interface Api {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body?: unknown): Promise<T>;
  del<T>(path: string, body?: unknown): Promise<T>;
  /** Connexion (Apple, Google, test) : enregistre les jetons reçus. */
  signIn(path: string, body: unknown): Promise<MobileSession>;
  signOut(): Promise<void>;
}

interface Deps {
  baseUrl: string;
  storage: TokenStorage;
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  /** Appelé quand la session est perdue (refresh refusé). */
  onSessionExpired?: () => void;
}

const REFRESH_PATH = '/api/mobile/auth/refresh';

export function createApi(deps: Deps): Api {
  const doFetch = deps.fetch ?? ((url: string, init?: RequestInit) => fetch(url, init));
  const base = deps.baseUrl.replace(/\/$/, '');
  let refreshing: Promise<Tokens | null> | null = null;

  async function raw(method: string, path: string, body: unknown, token: string | null) {
    const headers: Record<string, string> = {
      accept: 'application/json',
      'x-csrf-token': 'mobile',
    };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    try {
      return await doFetch(`${base}${path}`, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new ApiError('OFFLINE', 0);
    }
  }

  async function parse<T>(res: Response): Promise<T> {
    const text = await res.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    if (res.ok) return data as T;
    const code =
      data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : '';
    // Codes stables du serveur en MAJUSCULES ; tout le reste devient générique.
    throw new ApiError(
      /^[A-Z_]+$/.test(code) ? code : res.status >= 500 ? 'SERVER' : 'UNKNOWN',
      res.status,
    );
  }

  async function expire(): Promise<never> {
    await deps.storage.clear();
    deps.onSessionExpired?.();
    throw new ApiError('SESSION_EXPIRED', 401);
  }

  /**
   * Un seul refresh à la fois. `null` = le serveur refuse la session (401/403) :
   * on déconnecte. Toute autre erreur (réseau, 5xx, 429) est passagère : les
   * jetons sont gardés et l'erreur remonte, réessayable.
   */
  function refresh(current: Tokens): Promise<Tokens | null> {
    if (!refreshing) {
      refreshing = (async () => {
        try {
          for (let attempt = 1; ; attempt++) {
            const res = await raw(
              'POST',
              REFRESH_PATH,
              { refreshToken: current.refreshToken },
              null,
            );
            if (res.status === 401 || res.status === 403) return null;
            // 409 : un autre refresh du même compte est en cours côté serveur.
            if (res.status === 409 && attempt < 3) {
              await new Promise((r) => setTimeout(r, 400 * attempt));
              continue;
            }
            if (!res.ok) return parse<never>(res);
            const s = (await res.json()) as Tokens;
            const next = { accessToken: s.accessToken, refreshToken: s.refreshToken };
            await deps.storage.set(next);
            return next;
          }
        } finally {
          refreshing = null;
        }
      })();
    }
    return refreshing;
  }

  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const tokens = await deps.storage.get();
    const res = await raw(method, path, body, tokens?.accessToken ?? null);
    if (res.status !== 401) return parse<T>(res);
    if (!tokens) return expire();
    const fresh = await refresh(tokens);
    if (!fresh) return expire();
    const retry = await raw(method, path, body, fresh.accessToken);
    if (retry.status === 401) return expire();
    return parse<T>(retry);
  }

  return {
    get: (p) => request('GET', p),
    post: (p, b) => request('POST', p, b),
    patch: (p, b) => request('PATCH', p, b),
    put: (p, b) => request('PUT', p, b),
    del: (p, b) => request('DELETE', p, b),
    async signIn(path, body) {
      const session = await parse<MobileSession>(await raw('POST', path, body, null));
      await deps.storage.set({
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
      });
      return session;
    },
    signOut: () => deps.storage.clear(),
  };
}
