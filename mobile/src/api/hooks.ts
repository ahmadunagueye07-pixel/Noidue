// Données de la boucle du soir : Oggi, humeur, Ti penso, réponse, archive.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useSession } from '../state/session';
import { ApiError } from './client';
import type { ArchiveItem, Mood, MoodBlock, TodayDTO } from './types';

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
      return api.get<{ items: ArchiveItem[]; nextCursor: string | null }>(
        `/api/couple/answers${qs ? `?${qs}` : ''}`,
      );
    },
    getNextPageParam: (last) => last.nextCursor,
  });
}

export const MOOD_LABEL: Record<Mood, string> = {
  SERENO: 'Sereno',
  FELICE: 'Felice',
  STANCO: 'Stanco',
  PIOVOSO: 'Piovoso',
  TEMPESTOSO: 'Tempestoso',
};

export const LOW_MOODS: readonly Mood[] = ['STANCO', 'PIOVOSO', 'TEMPESTOSO'];
