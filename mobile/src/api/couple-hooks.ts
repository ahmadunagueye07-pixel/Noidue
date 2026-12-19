// Noi : projets, tappe, fondo, histoire du couple et cycle. Le cache
// ['couple'] reste la seule source : chaque réponse du serveur le remplace.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shareBody, type CycleData } from '../lib/cycle';
import { prefs } from '../lib/storage';
import { useSession } from '../state/session';
import type { CoupleState, LifeProjectDTO, ProjectType } from './types';

export const coupleKey = ['couple'] as const;
const cycleKey = ['myCycle'] as const;

const projectPath = (id: string) => `/api/couple/projects/${encodeURIComponent(id)}`;
const stepPath = (projectId: string, stepId: string) =>
  `${projectPath(projectId)}/steps/${encodeURIComponent(stepId)}`;

function useCoupleCache() {
  const qc = useQueryClient();
  const projects = (fn: (ps: LifeProjectDTO[]) => LifeProjectDTO[]) =>
    qc.setQueryData<CoupleState | null>(coupleKey, (s) =>
      s ? { ...s, projects: fn(s.projects) } : s,
    );
  return {
    qc,
    projects,
    /** Replaces (or appends) one project with the server's copy. */
    put: (p: LifeProjectDTO) =>
      projects((ps) =>
        ps.some((x) => x.id === p.id) ? ps.map((x) => (x.id === p.id ? p : x)) : [...ps, p],
      ),
    remove: (id: string) => projects((ps) => ps.filter((x) => x.id !== id)),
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
  return useMutation({
    mutationFn: (input: NewProject) => api.post<LifeProjectDTO>('/api/couple/projects', input),
    onSuccess: cache.put,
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
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ProjectPatch }) =>
      api.patch<LifeProjectDTO>(projectPath(id), patch),
    onSuccess: cache.put,
  });
}

export function useDeleteProject() {
  const { api } = useSession();
  const cache = useCoupleCache();
  return useMutation({
    mutationFn: (id: string) => api.del<null>(projectPath(id)),
    onSuccess: (_r, id) => cache.remove(id),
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
  return useMutation({
    mutationFn: ({ projectId, step }: { projectId: string; step: StepInput }) =>
      api.post<LifeProjectDTO>(`${projectPath(projectId)}/steps`, step),
    onSuccess: cache.put,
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
      await cache.qc.cancelQueries({ queryKey: coupleKey });
      const prev = cache.qc.getQueryData<CoupleState | null>(coupleKey);
      const done = patch.done;
      if (done !== undefined)
        cache.projects((ps) =>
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
  });
}

/** « Insieme da » and the city, at the top of Noi. */
export function useSaveStory() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { since: string | null; city: string | null }) =>
      api.patch<CoupleState>('/api/couple/settings', v),
    onSuccess: (s) => qc.setQueryData(coupleKey, s),
  });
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

function setShared(qc: ReturnType<typeof useQueryClient>, cycleShared: boolean) {
  qc.setQueryData<CoupleState | null>(coupleKey, (s) =>
    s ? { ...s, me: { ...s.me, cycleShared } } : s,
  );
}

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
      setShared(qc, false);
    },
  });
}
