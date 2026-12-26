// Photos de profil : la mienne et celle de mon partenaire. Les liens sont
// signés pour une heure : relus à chaque onglet ouvert, au retour dans l'app
// et quand le partenaire change ; une image déjà vue se garde par l'id de la
// photo (cacheKey), pas par son lien.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { discardMedia, newJob, sendJob, type Prepared } from '../lib/media';
import { useCouple, useSession } from '../state/session';
import { confirmUpload } from './memory-hooks';
import type { CouplePhotos } from './types';

export const photosKey = ['photos'] as const;

export function usePhotos() {
  const { api, signedIn } = useSession();
  const couple = useCouple().data;
  // Someone joins or leaves: the other photo changes with them.
  const partnerId = couple?.partner?.id ?? null;
  return useQuery({
    queryKey: [...photosKey, partnerId],
    // No space yet: no photo either (the server would answer NO_COUPLE).
    enabled: signedIn && !!couple,
    staleTime: 30_000,
    refetchInterval: 30 * 60_000,
    queryFn: () => api.get<CouplePhotos>('/api/couple/photos'),
  });
}

/** The server's answer is the truth: a reading already on its way must not undo it. */
function useStorePhotos() {
  const qc = useQueryClient();
  return async (photos: CouplePhotos) => {
    await qc.cancelQueries({ queryKey: photosKey });
    qc.setQueriesData<CouplePhotos>({ queryKey: photosKey }, photos);
  };
}

export interface NewPhoto {
  prepared: Prepared;
  signal?: AbortSignal;
}

/** « Cambia la foto »: the square goes to the storage, then becomes my photo. */
export function useSetPhoto() {
  const { api } = useSession();
  const store = useStorePhotos();
  return useMutation({
    mutationFn: async ({ prepared, signal }: NewPhoto) => {
      const job = newJob('profile', prepared);
      try {
        const uploadId = await sendJob(api, job, undefined, signal);
        return await confirmUpload(job, () => api.put<CouplePhotos>('/api/me/photo', { uploadId }));
      } finally {
        discardMedia(prepared);
      }
    },
    onSuccess: store,
  });
}

/** « Rimuovi la foto »: the initial comes back. */
export function useRemovePhoto() {
  const { api } = useSession();
  const store = useStorePhotos();
  return useMutation({
    mutationFn: () => api.del<CouplePhotos>('/api/me/photo'),
    onSuccess: store,
  });
}
