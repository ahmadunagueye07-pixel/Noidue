// Données de la boucle du soir : Oggi, humeur, Ti penso, réponse, archive.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { isWaiting, type PartBody } from '../lib/partita';
import { sendWaiting } from '../offline/queue';
import { useSession } from '../state/session';
import { ApiError, type Api } from './client';
import { isOffline, LIVE_MS, pollEvery } from './retry';
import { settle } from './settle';
import type {
  ArchivePage,
  GiochiDTO,
  JourneyDTO,
  Mood,
  MoodBlock,
  PartitaDTO,
  ReactionKind,
  ReactionsDTO,
  TodayDTO,
} from './types';

export const todayKey = ['today'] as const;

/** How long the evening's reading waits for what this phone still has to send. */
const SEND_FIRST_MS = 4_000;

export function useToday() {
  const { api, queue, signedIn } = useSession();
  return useQuery({
    queryKey: todayKey,
    enabled: signedIn,
    queryFn: async () => {
      await sendWaiting(queue, SEND_FIRST_MS);
      return api.get<TodayDTO>('/api/couple/today');
    },
    // Mood, answer, reaction, « Ti penso »: at any hour, before and after the ritual.
    refetchInterval: pollEvery(LIVE_MS),
  });
}

/** Pose l'humeur ; hors ligne, elle part plus tard (même clientId). */
export function useSetMood() {
  const { api, queue } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (value: Mood): Promise<MoodBlock | null> => {
      // `at` : le moment du choix, pour qu'un envoi retardé après minuit
      // reste sur le bon jour.
      const body = { value, clientId: Crypto.randomUUID(), at: new Date().toISOString() };
      try {
        return await api.post<MoodBlock>('/api/couple/mood', body);
      } catch (err) {
        if (isOffline(err)) {
          await queue.enqueue({
            clientId: body.clientId,
            kind: 'mood',
            body,
            createdAt: new Date().toISOString(),
          });
          return null;
        }
        throw err;
      }
    },
    onMutate: async (value) => {
      await qc.cancelQueries({ queryKey: todayKey });
      const prev = qc.getQueryData<TodayDTO>(todayKey);
      if (prev?.mood)
        qc.setQueryData<TodayDTO>(todayKey, { ...prev, mood: { ...prev.mood, mine: value } });
      return { prev };
    },
    onSuccess: async (block) => {
      if (block) await settle<TodayDTO>(qc, todayKey, (t) => t && { ...t, mood: block });
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(todayKey, ctx.prev);
    },
  });
}

export function useTiPenso() {
  const { api } = useSession();
  return useMutation({ mutationFn: () => api.post<null>('/api/couple/ti-penso') });
}

/** Scelle la réponse du soir. Hors ligne : gardée et renvoyée, jamais perdue. */
export function useSealAnswer() {
  const { api, queue } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      day: string;
      text: string;
      clientId: string;
    }): Promise<TodayDTO | 'QUEUED'> => {
      try {
        return await api.post<TodayDTO>('/api/couple/answers', input);
      } catch (err) {
        if (isOffline(err)) {
          await queue.enqueue({
            clientId: input.clientId,
            kind: 'answer',
            body: input,
            createdAt: new Date().toISOString(),
          });
          return 'QUEUED';
        }
        throw err;
      }
    },
    onSuccess: async (today) => {
      if (today !== 'QUEUED') await settle(qc, todayKey, today);
      void qc.invalidateQueries({ queryKey: ['archive'] });
    },
  });
}

/** « Sigilla la mia metà » : for good. The whole evening comes back with it. */
export function useSealHalf() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (half: { week: string; text: string; clientId: string }) =>
      api.post<TodayDTO>('/api/couple/sentence', half),
    onSuccess: (today) => settle(qc, todayKey, today),
  });
}

export function useArchive(tema: string | null) {
  const { api, signedIn } = useSession();
  return useInfiniteQuery({
    queryKey: ['archive', tema],
    enabled: signedIn,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const q = new URLSearchParams();
      if (tema) q.set('tema', tema);
      if (pageParam) q.set('cursor', pageParam);
      const qs = q.toString();
      return api.get<ArchivePage>(`/api/couple/answers${qs ? `?${qs}` : ''}`);
    },
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** « Fatta stasera, insieme » ; on the last evening, the phrase of the week. */
export function useMarkJourney() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { phrase?: string }) => api.post<JourneyDTO>('/api/couple/journey', input),
    onSuccess: (journey) => settle<TodayDTO>(qc, todayKey, (t) => t && { ...t, journey }),
  });
}

/** My reaction to the partner's answer of `day` (`null` takes it back). */
export function useReact() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { day: string; kind: ReactionKind | null }) =>
      api.put<ReactionsDTO>('/api/couple/answers/reaction', input),
    onSuccess: async (reactions, { day }) => {
      await settle<TodayDTO>(qc, todayKey, (t) => (t?.day === day ? { ...t, reactions } : t));
      void qc.invalidateQueries({ queryKey: ['archive'] });
    },
  });
}

// ── Giochi ─────────────────────────────────────────────────────────────────

export const giochiKey = ['giochi'] as const;
export const partitaKey = (id: string) => ['partita', id] as const;

/** While my partner's part is missing, the open game looks for it this often. */
const PARTITA_POLL_MS = 4_000;

/** `watching`: the page is on screen, a game may begin or move on at any time. */
export function useGiochi({ watching = false }: { watching?: boolean } = {}) {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: giochiKey,
    enabled: signedIn,
    queryFn: async () => {
      const v = await api.get<GiochiDTO>('/api/couple/games');
      // Oggi reads it too: games we cannot make out must not take the home down.
      if (!v?.games || !v.partite || !v.playedToday || !v.sfida) throw new ApiError('UNKNOWN', 200);
      return v;
    },
    refetchInterval: pollEvery(watching ? LIVE_MS : false),
  });
}

/** « Fatto stasera, insieme » for the weekly challenge. */
export function useSfida() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<GiochiDTO>('/api/couple/games/sfida'),
    onSuccess: (g) => settle(qc, giochiKey, g),
  });
}

/** « Hai un codice? » : Premium opens for the two, until the day the server answers. */
export function useRedeemCode() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) =>
      api.post<{ premiumUntil: string }>('/api/couple/premium-code', { code }),
    // Read again, the games lose their locks and gain their rules.
    onSuccess: () => void qc.invalidateQueries({ queryKey: giochiKey }),
  });
}

export function usePartita(id: string) {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: partitaKey(id),
    enabled: signedIn,
    queryFn: () => api.get<PartitaDTO>(`/api/couple/games/partite/${encodeURIComponent(id)}`),
    refetchInterval: (q) =>
      pollEvery(q.state.data && isWaiting(q.state.data) ? PARTITA_POLL_MS : false)(q),
  });
}

/** Every step answers with the whole game; Giochi then shows where it stands. */
function usePartitaCall<T>(call: (api: Api, input: T) => Promise<PartitaDTO>) {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: T) => call(api, input),
    onSuccess: async (p) => {
      await settle(qc, partitaKey(p.id), p);
      void qc.invalidateQueries({ queryKey: giochiKey });
    },
  });
}

/** « Iniziamo » : the game under way, or a new one. `again`: other cards tonight. */
export const useStartPartita = () =>
  usePartitaCall((api, input: { gameId: string; again?: boolean }) =>
    api.post('/api/couple/games/partite', input),
  );

/** My whole part, sealed for good. Sent twice, the server keeps the first. */
export const useSealPart = (id: string) =>
  usePartitaCall((api, part: PartBody) =>
    api.post(`/api/couple/games/partite/${encodeURIComponent(id)}/parte`, part),
  );

/** The second step: the lie I found, the wish I chose. */
export const useChooseInPartita = (id: string) =>
  usePartitaCall((api, choice: number) =>
    api.post(`/api/couple/games/partite/${encodeURIComponent(id)}/scelta`, { choice }),
  );

/** I have seen how it ended: the game leaves the top of Giochi. */
export function useSeenPartita(id: string) {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<null>(`/api/couple/games/partite/${encodeURIComponent(id)}/vista`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: giochiKey }),
  });
}

export { LOW_MOODS, MOOD_LABEL } from '../lib/moods';
