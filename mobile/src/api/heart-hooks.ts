// « I vostri cuori » : la collection, et une semaine avec ses soirées.
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useSession } from '../state/session';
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
