// Noi : projets, tappe, fondo, histoire du couple et cycle. Le cache
// ['couple'] reste la seule source : chaque réponse du serveur le remplace.
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { shareBody, type CycleData } from '../lib/cycle';
import { prefs } from '../lib/storage';
import { useSession } from '../state/session';
import { useSendMark } from './send-mark';
import { settle } from './settle';
import type { CoupleState, LifeProjectDTO, ProjectType } from './types';

export const coupleKey = ['couple'] as const;
const cycleKey = ['myCycle'] as const;

const projectPath = (id: string) => `/api/couple/projects/${encodeURIComponent(id)}`;
const stepPath = (projectId: string, stepId: string) =>
  `${projectPath(projectId)}/steps/${encodeURIComponent(stepId)}`;

type Projects = (ps: LifeProjectDTO[]) => LifeProjectDTO[];
const withProjects = (fn: Projects) => (s: CoupleState | null | undefined) =>
  s ? { ...s, projects: fn(s.projects) } : s;

function useCoupleCache() {
  const qc = useQueryClient();
  const projects = (fn: Projects) => settle<CoupleState | null>(qc, coupleKey, withProjects(fn));
  return {
    qc,
    projects,
    /** Replaces (or appends) one project with the server's copy. */
    put: (p: LifeProjectDTO) =>
      projects((ps) =>
        ps.some((x) => x.id === p.id) ? ps.map((x) => (x.id === p.id ? p : x)) : [...ps, p],
      ),
    remove: (id: string) => projects((ps) => ps.filter((x) => x.id !== id)),
    /** After a failure, what is really there: it may have arrived, or be gone meanwhile. */
    reread: () => void qc.invalidateQueries({ queryKey: coupleKey }),
  };
}

export interface NewProject {
  type: ProjectType;
  title: string;
  targetLabel: string | null;
  targetDate: string | null;
  /** Becomes step 1, before the type's template steps. */
  firstStep: string | null;
}

export function useAddProject() {
  const { api } = useSession();
  const cache = useCoupleCache();
  const mark = useSendMark();
  return useMutation({
    mutationFn: (input: NewProject) =>
      api.post<LifeProjectDTO>('/api/couple/projects', { ...input, clientId: mark.of(input) }),
    onSuccess: (p) => {
      mark.arrived();
      return cache.put(p);
    },
    onError: cache.reread,
  });
}

export interface ProjectPatch {
  title?: string;
  targetLabel?: string | null;
  targetDate?: string | null;
  goalCents?: number | null;
  savedCents?: number;
  /** Added to the fund in one statement on the server (both partners can add at once). */
  addCents?: number;
}

export function useUpdateProject() {
  const { api } = useSession();
  const cache = useCoupleCache();
  const mark = useSendMark();
  return useMutation({
    /** `shown`: the total on the screen when the amount to add was typed. */
    mutationFn: ({ id, patch, shown }: { id: string; patch: ProjectPatch; shown?: number }) =>
      api.patch<LifeProjectDTO>(
        projectPath(id),
        patch.addCents === undefined
          ? patch
          : { ...patch, clientId: mark.of([id, patch, shown ?? null]) },
      ),
    onSuccess: (p, { patch }) => {
      if (patch.addCents !== undefined) mark.arrived();
      return cache.put(p);
    },
    onError: cache.reread,
  });
}

export function useDeleteProject() {
  const { api } = useSession();
  const cache = useCoupleCache();
  return useMutation({
    mutationFn: (id: string) => api.del<null>(projectPath(id)),
    onSuccess: (_r, id) => cache.remove(id),
    onError: cache.reread,
  });
}

export interface StepInput {
  title: string;
  ownerId: string | null;
  dueLabel: string | null;
}

export function useAddStep() {
  const { api } = useSession();
  const cache = useCoupleCache();
  const mark = useSendMark();
  return useMutation({
    mutationFn: (v: { projectId: string; step: StepInput }) =>
      api.post<LifeProjectDTO>(`${projectPath(v.projectId)}/steps`, {
        ...v.step,
        clientId: mark.of(v),
      }),
    onSuccess: (p) => {
      mark.arrived();
      return cache.put(p);
    },
    onError: cache.reread,
  });
}

/** « Segna come fatto » shows at once; a refusal puts the step back. */
export function useUpdateStep() {
  const { api } = useSession();
  const cache = useCoupleCache();
  return useMutation({
    mutationFn: (v: {
      projectId: string;
      stepId: string;
      patch: Partial<StepInput> & { done?: boolean };
    }) => api.patch<LifeProjectDTO>(stepPath(v.projectId, v.stepId), v.patch),
    onMutate: async ({ projectId, stepId, patch }) => {
      const prev = cache.qc.getQueryData<CoupleState | null>(coupleKey);
      const done = patch.done;
      if (done !== undefined)
        await cache.projects((ps) =>
          ps.map((p) =>
            p.id !== projectId
              ? p
              : { ...p, steps: p.steps.map((s) => (s.id === stepId ? { ...s, done } : s)) },
          ),
        );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx) cache.qc.setQueryData(coupleKey, ctx.prev);
      cache.reread();
    },
    onSuccess: cache.put,
  });
}

export function useDeleteStep() {
  const { api } = useSession();
  const cache = useCoupleCache();
  return useMutation({
    mutationFn: ({ projectId, stepId }: { projectId: string; stepId: string }) =>
      api.del<LifeProjectDTO>(stepPath(projectId, stepId)),
    onSuccess: cache.put,
    onError: cache.reread,
  });
}

/** « Insieme da » and the city, at the top of Noi. */
export type StoryPatch = { since?: string | null; city?: string | null };

export function useSaveStory() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: StoryPatch) => api.patch<CoupleState>('/api/couple/settings', v),
    onSuccess: (s) => settle(qc, coupleKey, s),
  });
}

// ── Le vostre date : chaque réponse est l'état du couple ─────────────────────

const datePath = (id: string) => `/api/couple/dates/${encodeURIComponent(id)}`;

/** `date`: `MM-DD`, or `YYYY-MM-DD` when the year of the first time is known. */
export interface DateBody {
  title: string;
  date: string;
}

function useCoupleMutation<V>(call: (v: V) => Promise<CoupleState>, arrived?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSuccess: (s: CoupleState) => {
      arrived?.();
      return settle(qc, coupleKey, s);
    },
    // The partner changed the list meanwhile (a date gone, the 20 reached), or
    // only the answer was lost: show what is there, so the next touch works.
    onError: () => void qc.invalidateQueries({ queryKey: coupleKey }),
  });
}

export function useAddDate() {
  const { api } = useSession();
  const mark = useSendMark();
  return useCoupleMutation(
    (v: DateBody) => api.post<CoupleState>('/api/couple/dates', { ...v, clientId: mark.of(v) }),
    () => mark.arrived(),
  );
}

export function useUpdateDate() {
  const { api } = useSession();
  return useCoupleMutation(({ id, ...v }: Partial<DateBody> & { id: string }) =>
    api.patch<CoupleState>(datePath(id), v),
  );
}

export function useDeleteDate() {
  const { api } = useSession();
  return useCoupleMutation((id: string) => api.del<CoupleState>(datePath(id)));
}

/** `MM-DD`, never the year; null removes it. */
export function useSetBirthday() {
  const { api } = useSession();
  return useCoupleMutation((birthday: string | null) =>
    birthday
      ? api.put<CoupleState>('/api/me/birthday', { birthday })
      : api.del<CoupleState>('/api/me/birthday'),
  );
}

// ── Ciclo : sur le téléphone ; sur le serveur seulement le temps du partage ──

export function useMyCycle() {
  return useQuery({
    queryKey: cycleKey,
    queryFn: () => prefs.get<CycleData | null>('cycle', null),
    staleTime: Infinity,
  });
}

/** Saves my dates; while shared, the server copy changes first (both or nothing). */
export function useSaveMyCycle() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      data,
      shared,
      today,
    }: {
      data: CycleData;
      shared: boolean;
      /** The couple's day (TodayDTO.day). */
      today: string;
    }) => {
      if (shared) await api.put<null>('/api/me/cycle', shareBody(data, today));
      await prefs.set('cycle', data);
      return data;
    },
    onSuccess: (data) => qc.setQueryData(cycleKey, data),
  });
}

const setShared = (qc: QueryClient, cycleShared: boolean) =>
  settle<CoupleState | null>(qc, coupleKey, (s) =>
    s ? { ...s, me: { ...s.me, cycleShared } } : s,
  );

export function useShareCycle() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ data, today }: { data: CycleData; today: string }) =>
      api.put<null>('/api/me/cycle', shareBody(data, today)),
    onSuccess: () => setShared(qc, true),
  });
}

export function useUnshareCycle() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.del<null>('/api/me/cycle'),
    onSuccess: () => setShared(qc, false),
  });
}

/** « Cancella le date »: stops sharing first, then forgets the dates on this phone. */
export function useClearMyCycle() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (shared: boolean) => {
      if (shared) await api.del<null>('/api/me/cycle');
      await prefs.remove('cycle');
    },
    onSuccess: () => {
      qc.setQueryData(cycleKey, null);
      return setShared(qc, false);
    },
  });
}
