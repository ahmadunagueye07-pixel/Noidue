// Session Noidue : client API unique, file hors ligne, état connecté.
import {
  focusManager,
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { ApiError, createApi, type Api } from '../api/client';
import { pollEvery, retryRead } from '../api/retry';
import type { CoupleState, MobileSession } from '../api/types';
import { API_URL } from '../lib/config';
import { localDay } from '../lib/dates';
import { clearExports } from '../lib/export';
import { clearMediaCache } from '../lib/media-files';
import { kv, prefs, tokenStorage } from '../lib/storage';
import { clearPin } from '../lock/pin-store';
import { createOfflineQueue, type OfflineQueue } from '../offline/queue';
import { accountChanged, wipeAccountData } from './account-data';
import { PHONE_LINE } from './salute';
import { keepSnapshots, restoreSnapshots, SNAPSHOT_PREFIX } from './snapshot';
import { tonightKey } from './tonight';

/** « Esci dall'account » never waits longer than this for the server. */
const SIGN_OUT_MS = 5_000;

export interface Me {
  id: string;
  firstName: string | null;
}

interface SessionValue {
  ready: boolean;
  signedIn: boolean;
  me: Me | null;
  api: Api;
  queue: OfflineQueue;
  queryClient: QueryClient;
  onboardingDone: boolean;
  setOnboardingDone(v: boolean): Promise<void>;
  /** Après Apple / Google / accès de test. */
  signIn(path: string, body: unknown): Promise<MobileSession>;
  /** « Esci dall'account » : le serveur invalide les jetons du compte et oublie ce téléphone, puis le téléphone oublie tout. */
  signOut(): Promise<void>;
  /** Après « Elimina il mio account » : le serveur a déjà tout effacé. */
  forget(): Promise<void>;
}

const Ctx = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [onboardingDone, setOnboarding] = useState(false);

  const value = useMemo(() => {
    // The partner left, or the space was erased, while this phone looked
    // elsewhere: the first request refused for that re-reads the space, and the
    // tabs then send on to the right screen.
    const spaceChanged = (err: unknown) => {
      if (err instanceof ApiError && (err.code === 'COUPLE_CLOSED' || err.code === 'NO_COUPLE'))
        void queryClient.invalidateQueries({ queryKey: ['couple'] });
    };
    const queryClient: QueryClient = new QueryClient({
      queryCache: new QueryCache({
        onError: (err, query) => {
          if (query.queryKey[0] !== 'couple') spaceChanged(err);
        },
      }),
      mutationCache: new MutationCache({
        onError: (err) => {
          spaceChanged(err);
          // The server may have done it, only its answer is lost: look again.
          if (err instanceof ApiError && err.timedOut) void queryClient.invalidateQueries();
        },
      }),
      defaultOptions: {
        queries: { retry: retryRead, refetchInterval: pollEvery(false), staleTime: 15_000 },
      },
    });
    keepSnapshots(queryClient, prefs);
    const api = createApi({
      baseUrl: API_URL,
      storage: tokenStorage,
      app: PHONE_LINE,
      onSessionExpired: () => {
        setSignedIn(false);
        queryClient.clear();
      },
    });
    const queue = createOfflineQueue({
      store: kv,
      send: async (item) => {
        const path = item.kind === 'answer' ? '/api/couple/answers' : '/api/couple/mood';
        await api.post(path, item.body);
      },
      // Une réponse refusée pour de bon (ex. partie trop tard) : on la rend au
      // brouillon et on prévient l'écran Domanda — jamais de perte silencieuse.
      onDrop: async (item, code) => {
        if (item.kind !== 'answer') return;
        const a = item.body as { day: string; text: string; clientId: string };
        await prefs.remove(`queued:${a.day}`);
        if (code !== 'ALREADY_SEALED') {
          await prefs.set(`draft:${a.day}`, { text: a.text, clientId: a.clientId });
          await prefs.set('lostAnswer', { day: a.day, text: a.text, code });
        }
        void queryClient.invalidateQueries({ queryKey: tonightKey });
        void queryClient.invalidateQueries({ queryKey: ['today'] });
      },
    });
    // Everything this phone keeps for the account: queue, drafts, settings,
    // export files, the photos seen or sent, the lock's code. Never carried
    // over to another account.
    const wipePhone = async () => {
      await wipeAccountData(prefs, queue);
      clearExports();
      await clearMediaCache();
      await clearPin();
    };
    return { api, queue, queryClient, wipePhone };
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        // iOS keeps the keychain when the app is deleted: a new install always
        // starts signed out, never with the old session and the lock forgotten.
        if (!(await prefs.get('installed', false))) {
          await tokenStorage.clear();
          await clearPin();
          await prefs.set('installed', true);
        }
        const [tokens, storedMe, done] = await Promise.all([
          tokenStorage.get(),
          prefs.get<Me | null>('me', null),
          prefs.get('onboardingDone', false),
        ]);
        if (tokens) await restoreSnapshots(value.queryClient, prefs, localDay());
        setSignedIn(!!tokens);
        setMe(tokens ? storedMe : null);
        setOnboarding(done);
      } catch {
        // Storage unreadable: start signed out rather than never start.
        setSignedIn(false);
      } finally {
        setReady(true);
      }
    })();
  }, [value]);

  // React Native has no "window focused" event: hand the app state to TanStack
  // Query, so the screens refresh what went stale when the app comes back.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));
    return () => sub.remove();
  }, []);

  // File hors ligne : renvoi au démarrage, au retour au premier plan, et
  // toutes les 30 s tant qu'il reste quelque chose à envoyer.
  useEffect(() => {
    if (!signedIn) return;
    const flush = async () => {
      const before = (await value.queue.pending()).length;
      if (!before) return;
      const { sent } = await value.queue.flush();
      if (sent) void value.queryClient.invalidateQueries({ queryKey: ['today'] });
    };
    void flush();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void flush());
    const timer = setInterval(() => void flush(), 30_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [signedIn, value]);

  const ctx: SessionValue = {
    ready,
    signedIn,
    me,
    api: value.api,
    queue: value.queue,
    queryClient: value.queryClient,
    onboardingDone,
    async setOnboardingDone(v) {
      setOnboarding(v);
      await prefs.set('onboardingDone', v);
    },
    async signIn(path, body) {
      const previous = await prefs.get<Me | null>('me', null);
      const session = await value.api.signIn(path, body);
      // Session expirée puis autre compte sur ce téléphone : les réponses en
      // attente et les brouillons de l'ancien compte ne partent jamais avec lui.
      if (accountChanged(previous?.id, session.user.id)) {
        try {
          await value.wipePhone();
        } catch (err) {
          // Nothing of the previous account may leave with this one: no session then.
          await value.api.signOut().catch(() => undefined);
          throw err;
        }
        value.queryClient.clear();
        setOnboarding(false);
      }
      setMe(session.user);
      await prefs.set('me', session.user);
      setSignedIn(true);
      return session;
    },
    async signOut() {
      // Le serveur d'abord : plus de notifications, et les jetons de ce compte
      // cessent de valoir partout (un refresh token copié ne sert plus à rien).
      // Hors ligne, le téléphone oublie quand même tout.
      await value.api
        .post('/api/me/sign-out', undefined, { timeoutMs: SIGN_OUT_MS })
        .catch(() => undefined);
      await ctx.forget();
    },
    async forget() {
      // The tokens go first: whatever fails after, this phone is signed out.
      await value.api.signOut();
      try {
        await value.wipePhone();
      } catch {
        // A setting left behind is wiped again at the next sign-in of another account.
      } finally {
        setSignedIn(false);
        setOnboarding(false);
        setMe(null);
        value.queryClient.clear();
        // An answer arrived during the wipe may have been written down again.
        await prefs.removePrefix(SNAPSHOT_PREFIX).catch(() => undefined);
      }
    },
  };

  return (
    <QueryClientProvider client={value.queryClient}>
      <Ctx.Provider value={ctx}>{children}</Ctx.Provider>
    </QueryClientProvider>
  );
}

export function useSession(): SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}

/** L'espace du couple ; `null` quand il n'existe pas encore (404 NO_COUPLE). */
export function useCouple(opts: { poll?: number | false } = {}) {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: ['couple'],
    enabled: signedIn,
    refetchInterval: pollEvery(opts.poll ?? false),
    queryFn: async (): Promise<CoupleState | null> => {
      try {
        return await api.get<CoupleState>('/api/couple');
      } catch (err) {
        if (err instanceof ApiError && err.code === 'NO_COUPLE') return null;
        throw err;
      }
    },
  });
}
