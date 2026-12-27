// Client HTTP de Noidue : Bearer + CSRF mobile, un seul refresh partagé sur
// 401, erreurs typées (ApiError.code) — l'écran choisit son message via
// messageFor(code), jamais via le texte brut du serveur. Chaque appel a une
// limite de temps : une réponse perdue devient OFFLINE, jamais un rond sans fin.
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
    /** The server may have received the call: only its answer never came. */
    public readonly timedOut = false,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

export interface CallOptions {
  /** For a call known to be long (export), or one nobody should wait for. */
  timeoutMs?: number;
}

export interface Api {
  get<T>(path: string, opts?: CallOptions): Promise<T>;
  post<T>(path: string, body?: unknown, opts?: CallOptions): Promise<T>;
  patch<T>(path: string, body?: unknown, opts?: CallOptions): Promise<T>;
  put<T>(path: string, body?: unknown, opts?: CallOptions): Promise<T>;
  del<T>(path: string, body?: unknown, opts?: CallOptions): Promise<T>;
  /** An image, as the server gives it. */
  bytes(path: string, opts?: CallOptions): Promise<ArrayBuffer>;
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
  /** « android 15; 1.0.0 » : joint à chaque appel, une erreur du serveur dit alors où chercher. */
  app?: string | undefined;
}

const REFRESH_PATH = '/api/mobile/auth/refresh';

// Android's own network stack waits for ever (its three timeouts are 0 in
// React Native, and in Expo's fetch built on it): the limit is ours to set.
const READ_MS = 10_000;
const WRITE_MS = 20_000;
/** For what takes the server long: everything a couple wrote, erasing it, drawing an image. */
export const LONG_MS = 60_000;

/** An answer read to its end: the limit covers the body too. */
interface Reply {
  status: number;
  ok: boolean;
  text: string;
  /** In place of the text, when an image was asked for and given. */
  bytes?: ArrayBuffer;
}

interface Sending extends CallOptions {
  image?: boolean;
}

export function createApi(deps: Deps): Api {
  const doFetch = deps.fetch ?? ((url: string, init?: RequestInit) => fetch(url, init));
  const base = deps.baseUrl.replace(/\/$/, '');
  let refreshing: Promise<Tokens | null> | null = null;
  // Signing in or out starts another session: what a call of the one before
  // still brings back (new tokens, a refusal) must not touch it.
  let session = 0;
  // The server no longer knows this account: said as such until another one
  // signs in, even by the calls made once the tokens are cleared.
  let gone = false;

  async function change(write: () => Promise<void>): Promise<void> {
    session++;
    refreshing = null;
    gone = false;
    try {
      await write();
    } finally {
      session++;
    }
  }

  async function raw(
    method: string,
    path: string,
    body: unknown,
    token: string | null,
    opts: Sending = {},
  ): Promise<Reply> {
    const headers: Record<string, string> = {
      accept: opts.image ? 'image/png, application/json' : 'application/json',
      'x-csrf-token': 'mobile',
    };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    if (deps.app) headers['x-noidue-app'] = deps.app;
    const limit = opts.timeoutMs ?? (method === 'GET' ? READ_MS : WRITE_MS);
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        (async () => {
          const res = await doFetch(`${base}${path}`, {
            method,
            headers,
            signal: ctrl.signal,
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          });
          const { status, ok } = res;
          if (opts.image && ok) return { status, ok, text: '', bytes: await res.arrayBuffer() };
          return { status, ok, text: await res.text() };
        })(),
        // Beside the abort, not after it: the wait ends even if the phone
        // does not close the connection.
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new ApiError('OFFLINE', 0, true));
            ctrl.abort();
          }, limit);
        }),
      ]);
    } catch (err) {
      throw err instanceof ApiError ? err : new ApiError('OFFLINE', 0);
    } finally {
      clearTimeout(timer);
    }
  }

  function read(res: Reply): unknown {
    if (!res.text) return null;
    try {
      return JSON.parse(res.text);
    } catch {
      return null;
    }
  }

  function codeIn(data: unknown): string {
    const error = data && typeof data === 'object' ? (data as { error?: unknown }).error : null;
    return typeof error === 'string' ? error : '';
  }

  function parse<T>(res: Reply): T {
    const data = read(res);
    if (res.ok) return data as T;
    const code = codeIn(data);
    // Codes stables du serveur en MAJUSCULES ; tout le reste devient générique.
    throw new ApiError(
      /^[A-Z_]+$/.test(code) ? code : res.status >= 500 ? 'SERVER' : 'UNKNOWN',
      res.status,
    );
  }

  async function expire(mine: number): Promise<never> {
    if (mine === session) {
      await deps.storage.clear();
      deps.onSessionExpired?.();
    }
    throw new ApiError(gone ? 'ACCOUNT_GONE' : 'SESSION_EXPIRED', 401);
  }

  /**
   * Un seul refresh à la fois. `null` = le serveur refuse la session (401/403) :
   * on déconnecte. Toute autre erreur (réseau, 5xx, 429) est passagère : les
   * jetons sont gardés et l'erreur remonte, réessayable.
   */
  function refresh(current: Tokens, mine: number): Promise<Tokens | null> {
    if (refreshing) return refreshing;
    const ask = async (): Promise<Tokens | null> => {
      for (let attempt = 1; ; attempt++) {
        const res = await raw('POST', REFRESH_PATH, { refreshToken: current.refreshToken }, null);
        if (res.status === 401 || res.status === 403) {
          if (mine === session) gone = codeIn(read(res)) === 'ACCOUNT_GONE';
          return null;
        }
        // 409 : un autre refresh du même compte est en cours côté serveur.
        if (res.status === 409 && attempt < 3) {
          await new Promise((r) => setTimeout(r, 400 * attempt));
          continue;
        }
        const s = parse<Tokens>(res);
        const next = { accessToken: s.accessToken, refreshToken: s.refreshToken };
        if (mine === session) await deps.storage.set(next);
        return next;
      }
    };
    const running = ask().finally(() => {
      if (refreshing === running) refreshing = null;
    });
    refreshing = running;
    return running;
  }

  async function send(
    method: string,
    path: string,
    body?: unknown,
    opts?: Sending,
  ): Promise<Reply> {
    let mine: number;
    let tokens: Tokens | null;
    do {
      mine = session;
      tokens = await deps.storage.get();
    } while (mine !== session);
    const res = await raw(method, path, body, tokens?.accessToken ?? null, opts);
    if (res.status !== 401) return res;
    if (!tokens) return expire(mine);
    const fresh = await refresh(tokens, mine);
    if (!fresh) return expire(mine);
    const retry = await raw(method, path, body, fresh.accessToken, opts);
    if (retry.status === 401) return expire(mine);
    return retry;
  }

  const request = async <T>(...call: Parameters<typeof send>): Promise<T> =>
    parse<T>(await send(...call));

  return {
    get: (p, o) => request('GET', p, undefined, o),
    post: (p, b, o) => request('POST', p, b, o),
    patch: (p, b, o) => request('PATCH', p, b, o),
    put: (p, b, o) => request('PUT', p, b, o),
    del: (p, b, o) => request('DELETE', p, b, o),
    async bytes(p, o) {
      const res = await send('GET', p, undefined, { ...o, image: true });
      return res.bytes ?? parse(res);
    },
    async signIn(path, body) {
      const s = parse<MobileSession>(await raw('POST', path, body, null));
      await change(() =>
        deps.storage.set({ accessToken: s.accessToken, refreshToken: s.refreshToken }),
      );
      return s;
    },
    signOut: () => change(() => deps.storage.clear()),
  };
}
