// Données de la boucle du soir : Oggi, humeur, Ti penso, réponse, archive.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { isWaiting, type PartBody } from '../lib/partita';
import { useSession } from '../state/session';
import { ApiError, type Api } from './client';
import { isOffline, pollEvery } from './retry';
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

export function useToday() {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: todayKey,
    enabled: signedIn,
    queryFn: () => api.get<TodayDTO>('/api/couple/today'),
    // Le soir, on regarde souvent si l'autre a répondu.
    refetchInterval: (q) => {
      const d = q.state.data;
      const evening = d?.phase === 'EVENING';
      return pollEvery(!evening ? 60_000 : d.partner.hasAnswered && d.mine ? false : 15_000)(q);
    },
    refetchOnWindowFocus: true,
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
    onSuccess: (block) => {
      const prev = qc.getQueryData<TodayDTO>(todayKey);
      if (block && prev) qc.setQueryData<TodayDTO>(todayKey, { ...prev, mood: block });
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
    onSuccess: (today) => {
      if (today !== 'QUEUED') qc.setQueryData(todayKey, today);
      void qc.invalidateQueries({ queryKey: ['archive'] });
    },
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
    onSuccess: (journey) => {
      const prev = qc.getQueryData<TodayDTO>(todayKey);
      if (prev) qc.setQueryData<TodayDTO>(todayKey, { ...prev, journey });
    },
  });
}

/** My reaction to the partner's answer of `day` (`null` takes it back). */
export function useReact() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { day: string; kind: ReactionKind | null }) =>
      api.put<ReactionsDTO>('/api/couple/answers/reaction', input),
    onSuccess: (reactions, { day }) => {
      const prev = qc.getQueryData<TodayDTO>(todayKey);
      if (prev?.day === day) qc.setQueryData<TodayDTO>(todayKey, { ...prev, reactions });
      void qc.invalidateQueries({ queryKey: ['archive'] });
    },
  });
}

// ── Giochi ─────────────────────────────────────────────────────────────────

export const giochiKey = ['giochi'] as const;
export const partitaKey = (id: string) => ['partita', id] as const;

/** While my partner's part is missing, the open game looks for it this often. */
const PARTITA_POLL_MS = 4_000;

/** `watching`: the page is on screen, and a game under way may move on. */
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
    refetchInterval: (q) => pollEvery(watching && q.state.data?.partite.length ? 15_000 : false)(q),
  });
}

/** « Fatto stasera, insieme » for the weekly challenge. */
export function useSfida() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<GiochiDTO>('/api/couple/games/sfida'),
    onSuccess: (g) => qc.setQueryData(giochiKey, g),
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
      // A look that left before this step must not land after it.
      await qc.cancelQueries({ queryKey: partitaKey(p.id) });
      qc.setQueryData(partitaKey(p.id), p);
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
