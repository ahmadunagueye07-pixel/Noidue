// « I vostri cuori » : la collection, une semaine avec ses soirées, et les
// images que le serveur en dessine : un cœur, une phrase, le poster.
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { keepImage, shareImage } from '../lib/condividi';
import { useSession } from '../state/session';
import { LONG_MS } from './client';
import type { HeartDetailDTO, HeartsDTO } from './types';

export function useHearts() {
  const { api, signedIn } = useSession();
  return useInfiniteQuery({
    queryKey: ['hearts'],
    enabled: signedIn,
    // This week's has changed with each answer: asked again at each visit.
    refetchOnMount: 'always',
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      api.get<HeartsDTO>(`/api/couple/hearts${pageParam ? `?cursor=${pageParam}` : ''}`),
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** `week`: its Monday. */
export function useHeart(week: string) {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: ['heart', week],
    enabled: signedIn,
    refetchOnMount: 'always',
    queryFn: () => api.get<HeartDetailDTO>(`/api/couple/hearts/${encodeURIComponent(week)}`),
  });
}

const IMAGE = '/api/couple/hearts/image';

function useShareImage(query: string, title: string) {
  const { api } = useSession();
  return useMutation({
    mutationFn: async () => {
      const png = await api.bytes(`${IMAGE}?${query}`, { timeoutMs: LONG_MS });
      await shareImage(await keepImage(png), title);
    },
  });
}

/** One week's heart, drawn to be sent or kept: its colours, never what was written. */
export const useShareHeart = (week: string) =>
  useShareImage(`week=${encodeURIComponent(week)}`, 'Il cuore della settimana');

/** The sentence of a week, whole, with its heart. */
export const useShareSentence = (week: string) =>
  useShareImage(`week=${encodeURIComponent(week)}&frase=1`, 'La vostra frase');

/** The finished hearts on one sheet: drawn anew at each visit, and gone with the page. */
export function usePoster() {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: ['poster'],
    enabled: signedIn,
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => keepImage(await api.bytes(IMAGE, { timeoutMs: LONG_MS })),
  });
}
