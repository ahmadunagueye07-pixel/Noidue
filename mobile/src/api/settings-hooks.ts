// Impostazioni : avvisi et météo du matin (profil), heure du rituel, quitter
// l'espace, supprimer le compte, exporter ses souvenirs.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { saveAndShare } from '../lib/export';
import { exportFileName } from '../lib/impostazioni';
import { prefs } from '../lib/storage';
import { wipeSpaceData } from '../state/account-data';
import { useSession } from '../state/session';
import { coupleKey } from './couple-hooks';
import { eraseAccount, leaveSpace } from './goodbye';
import { todayKey } from './hooks';
import { settle } from './settle';
import type { CoupleState, Profile } from './types';

export const profileKey = ['profile'] as const;

/** Everything a couple wrote, or erasing it: longer than any other call. */
const LONG_MS = 60_000;

export function useProfile() {
  const { api, signedIn } = useSession();
  return useQuery({
    queryKey: profileKey,
    enabled: signedIn,
    queryFn: () => api.get<Profile>('/api/me/profile'),
  });
}

export type ProfilePatch = Partial<
  Pick<Profile, 'lockEnabled' | 'notificationsEnabled' | 'morningMoodTime'>
>;

/** The switch moves at once and comes back if the server refuses. */
export function useUpdateProfile() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: ProfilePatch) => api.patch<Profile>('/api/me/profile', patch),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: profileKey });
      const prev = qc.getQueryData<Profile>(profileKey);
      if (prev) qc.setQueryData<Profile>(profileKey, { ...prev, ...patch });
      return { prev };
    },
    onError: (_e, _patch, ctx) => {
      if (ctx?.prev) qc.setQueryData(profileKey, ctx.prev);
    },
    onSuccess: (p) => settle(qc, profileKey, p),
  });
}

/** « Domanda della sera »: the partner is told; tonight or from tomorrow. */
export function useSetRitualTime() {
  const { api } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ritualTime: string) =>
      api.patch<CoupleState>('/api/couple/settings', { ritualTime }),
    onSuccess: async (state) => {
      await settle(qc, coupleKey, state);
      void qc.invalidateQueries({ queryKey: todayKey });
    },
  });
}

/**
 * « Esci dallo spazio di coppia » (and « Ricomincia da capo » for the one who
 * stays, alone in a closed space: the server then erases it).
 */
export function useLeaveCouple() {
  const { api, queue, setOnboardingDone } = useSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => leaveSpace(api),
    onSuccess: async () => {
      // A new space starts from the beginning: projects, then the tabs. The
      // cache is dropped (not set to null) so the screens still open behind
      // do not navigate on their own while the caller goes back to the start.
      await setOnboardingDone(false);
      qc.removeQueries();
      await wipeSpaceData(prefs, queue).catch(() => undefined);
    },
  });
}

/** « Elimina il mio account »: the server erases everything, then the phone forgets. */
export function useDeleteAccount() {
  const { api } = useSession();
  return useMutation({
    mutationFn: () => eraseAccount(api, LONG_MS),
  });
}

/** « Scarica i vostri ricordi ». */
export function useExportMemories() {
  const { api } = useSession();
  return useMutation({
    mutationFn: async () => {
      const data = await api.get<{ exportedAt: string }>('/api/me/export', { timeoutMs: LONG_MS });
      return saveAndShare(JSON.stringify(data, null, 2), exportFileName(data.exportedAt));
    },
  });
}
