// Données de la boucle du soir : Oggi, humeur, Ti penso, réponse, archive.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useSession } from '../state/session';
import { ApiError } from './client';
import type {
  ArchivePage,
  CasaDTO,
  GiochiDTO,
  JourneyDTO,
  Mood,
  MoodBlock,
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
      if (!d || d.phase !== 'EVENING') return 60_000;
      return d.partner.hasAnswered && d.mine ? false : 15_000;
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
        if (err instanceof ApiError && err.code === 'OFFLINE') {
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
        if (err instanceof ApiError && err.code === 'OFFLINE') {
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
export const casaKey = ['casa'] as const;

export function useGiochi() {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: giochiKey,
    enabled: signedIn,
    queryFn: () => api.get<GiochiDTO>('/api/couple/games'),
  });
}

/** « Iniziamo » for a game played away from the phone. */
export function usePlayed() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (gameId: string) => api.post<GiochiDTO>('/api/couple/games/played', { gameId }),
    onSuccess: (g) => qc.setQueryData(giochiKey, g),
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

/** The couple's last Casa dei sogni; refreshed while waiting for the partner. */
export function useCasa(waiting: boolean) {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: casaKey,
    enabled: signedIn,
    queryFn: () => api.get<CasaDTO | null>('/api/couple/games/casa'),
    refetchInterval: waiting ? 2500 : false,
  });
}

export function useStartCasa() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<CasaDTO>('/api/couple/games/casa'),
    onSuccess: (c) => {
      qc.setQueryData(casaKey, c);
      void qc.invalidateQueries({ queryKey: giochiKey });
    },
  });
}

export function usePickCasa() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { sessionId: string; round: number; choice: number }) =>
      api.post<CasaDTO>('/api/couple/games/casa/pick', input),
    onSuccess: (c) => qc.setQueryData(casaKey, c),
  });
}

export { LOW_MOODS, MOOD_LABEL } from '../lib/moods';
