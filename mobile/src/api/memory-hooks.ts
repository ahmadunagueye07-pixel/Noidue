// I vostri ricordi, foto del giorno, giardino segreto. Les liens des photos
// sont signés pour une heure ; une image déjà vue se garde par l'id du
// souvenir (cacheKey), pas par son lien : relire une liste ne la recharge pas.
// Le giardino ne reste jamais en mémoire : gcTime 0, relu à chaque ouverture.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { resetJob, sendJob, type UploadJob } from '../lib/media';
import { useSession } from '../state/session';
import { ApiError } from './client';
import { pollEvery } from './retry';
import { useSendMark } from './send-mark';
import type { GardenNoteDTO, MemoriesDTO, MemoryDetailDTO, MemoryDTO } from './types';

export const memoriesKey = ['memories'] as const;
export const albumKey = ['album'] as const;
export const memoryKey = (id: string) => ['memory', id] as const;
export const gardenKey = ['garden'] as const;

/** A memory my partner has just added is there the next time the page opens. */
const STALE = 30_000;
/** … and by itself while Noi stays open. */
const WATCH_MS = 60_000;
/** One memory open: a new link too soon would start its video again. */
const OPEN_STALE = 10 * 60_000;
const memoryPath = (id: string) => `/api/couple/memories/${encodeURIComponent(id)}`;

function memoriesPath(limit: number, cursor: string | null, projectId: string | null): string {
  const q = new URLSearchParams();
  q.set('limit', String(limit));
  if (cursor) q.set('cursor', cursor);
  if (projectId) q.set('project', projectId);
  return `/api/couple/memories?${q.toString()}`;
}

/** Noi: today's photos, the 10 latest memories and each project's photos. */
export function useMemories({ enabled, watching }: { enabled: boolean; watching: boolean }) {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: memoriesKey,
    enabled: signedIn && enabled,
    staleTime: STALE,
    refetchInterval: pollEvery(watching ? WATCH_MS : false),
    queryFn: () => api.get<MemoriesDTO>(memoriesPath(10, null, null)),
  });
}

/** « Tutti i ricordi »: the whole album (or one project's), 30 entries at a time. */
export function useAlbum(projectId: string | null = null) {
  const { api, signedIn } = useSession();
  return useInfiniteQuery({
    queryKey: [...albumKey, projectId ?? 'all'],
    enabled: signedIn,
    staleTime: STALE,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.get<MemoriesDTO>(memoriesPath(30, pageParam, projectId)),
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useMemory(id: string) {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: memoryKey(id),
    enabled: signedIn && id.length > 0,
    staleTime: OPEN_STALE,
    queryFn: () => api.get<MemoryDetailDTO>(memoryPath(id)),
  });
}

/** Everything that shows memories reads them again (Noi, album, project photos). */
function useRefreshMemories() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: memoriesKey });
    void qc.invalidateQueries({ queryKey: albumKey });
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The confirmation is idempotent on the server (same upload, same memory):
 * a lost connection or a file still being written is tried once more. A
 * refusal that makes the link useless sends both files again next time.
 */
export async function confirmUpload<T>(job: UploadJob, send: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await send();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      if (attempt === 1 && (code === 'OFFLINE' || code === 'UPLOAD_INCOMPLETE')) {
        await wait(1500);
        continue;
      }
      if (code === 'UPLOAD_EXPIRED' || code === 'UPLOAD_NOT_FOUND' || code === 'UPLOAD_INCOMPLETE')
        resetJob(job);
      throw e;
    }
  }
}

interface Sending {
  job: UploadJob;
  /** Whole percent of the two files sent. */
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface NewMemory extends Sending {
  title: string;
  place: string | null;
  day: string;
  projectId: string | null;
}

/** « Aggiungi un ricordo »: sends the files, then the memory itself. */
export function useAddMemory() {
  const { api } = useSession();
  const refresh = useRefreshMemories();
  return useMutation({
    mutationFn: async (input: NewMemory) => {
      const uploadId = await sendJob(api, input.job, input.onProgress, input.signal);
      const p = input.job.prepared;
      return confirmUpload(input.job, () =>
        api.post<MemoryDTO>('/api/couple/memories', {
          uploadId,
          title: input.title,
          place: input.place,
          day: input.day,
          projectId: input.projectId,
          width: p.width,
          height: p.height,
          durationMs: p.durationMs,
        }),
      );
    },
    onSuccess: refresh,
  });
}

export interface NewDailyPhoto extends Sending {
  caption: string | null;
}

/** « Aggiungi la tua »: today's photo, seen by the partner at once. */
export function useAddDailyPhoto() {
  const { api } = useSession();
  const qc = useQueryClient();
  const refresh = useRefreshMemories();
  return useMutation({
    mutationFn: async (input: NewDailyPhoto) => {
      const uploadId = await sendJob(api, input.job, input.onProgress, input.signal);
      const p = input.job.prepared;
      return confirmUpload(input.job, () =>
        api.post<MemoryDTO>('/api/couple/daily-photo', {
          uploadId,
          caption: input.caption,
          width: p.width,
          height: p.height,
        }),
      );
    },
    onSuccess: (memory) => {
      // On Noi at once, before the list is read again.
      qc.setQueryData<MemoriesDTO>(memoriesKey, (d) =>
        d ? { ...d, daily: { ...d.daily, mine: memory } } : d,
      );
      refresh();
    },
  });
}

export interface MemoryPatch {
  title?: string;
  place?: string | null;
  day?: string;
  projectId?: string | null;
}

/** The author edits a memory of the album (title, place, date, project). */
export function useUpdateMemory() {
  const { api } = useSession();
  const qc = useQueryClient();
  const refresh = useRefreshMemories();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: MemoryPatch }) =>
      api.patch<MemoryDTO>(memoryPath(id), patch),
    onSuccess: (memory) => {
      qc.setQueryData<MemoryDetailDTO>(memoryKey(memory.id), (d) => (d ? { ...d, memory } : d));
      refresh();
    },
  });
}

export function useDeleteMemory() {
  const { api } = useSession();
  const qc = useQueryClient();
  const refresh = useRefreshMemories();
  return useMutation({
    mutationFn: (id: string) => api.del<null>(memoryPath(id)),
    onSuccess: (_done, id) => {
      // The screen showing it is closing: it keeps what it shows until then.
      qc.removeQueries({ queryKey: memoryKey(id), type: 'inactive' });
      // Half of a pair gone: the other half is read again when it opens.
      void qc.invalidateQueries({ queryKey: ['memory'], refetchType: 'none' });
      refresh();
    },
  });
}

// ── Giardino segreto ───────────────────────────────────────────────────────

/** My own notes, read only while the garden is open (never kept afterwards). */
export function useGarden(open: boolean) {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: gardenKey,
    enabled: signedIn && open,
    gcTime: 0,
    staleTime: 0,
    queryFn: async () => (await api.get<{ notes: GardenNoteDTO[] }>('/api/me/garden')).notes,
  });
}

export function useAddGardenNote() {
  const { api } = useSession();
  const qc = useQueryClient();
  const mark = useSendMark();
  return useMutation({
    // The note's words are not kept once the garden closes (as for the list).
    gcTime: 0,
    mutationFn: (text: string) =>
      api.post<GardenNoteDTO>('/api/me/garden', { text, clientId: mark.of(text) }),
    onSuccess: (note) => {
      mark.arrived();
      // Read again after a failure, the list may already have it.
      qc.setQueryData<GardenNoteDTO[]>(gardenKey, (notes) =>
        notes ? [note, ...notes.filter((n) => n.id !== note.id)] : notes,
      );
    },
    onError: () => void qc.invalidateQueries({ queryKey: gardenKey }),
  });
}

export function useDeleteGardenNote() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: (id: string) => api.del<null>(`/api/me/garden/${encodeURIComponent(id)}`),
    onSuccess: (_done, id) =>
      qc.setQueryData<GardenNoteDTO[]>(gardenKey, (notes) => notes?.filter((n) => n.id !== id)),
    onError: () => void qc.invalidateQueries({ queryKey: gardenKey }),
  });
}
