// Ce que seul ce téléphone sait de la soirée : ma réponse qui attend le
// réseau, et les deux réponses déjà ouvertes ici. Domanda l'écrit, Oggi le lit.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { prefs } from '../lib/storage';

export interface Tonight {
  /** The text of my answer, kept until the server has it. */
  queued: string | null;
  /** The two answers were opened on this phone. */
  opened: boolean;
}

/** The last evening whose answers were opened (`YYYY-MM-DD`). */
const OPENED = 'letta';

export const tonightKey = ['tonight'] as const;

export function useTonight(day: string | undefined) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: [...tonightKey, day],
    enabled: !!day,
    // The phone's own memory: no network needed, and read once.
    networkMode: 'always',
    staleTime: Infinity,
    retry: false,
    refetchInterval: false,
    queryFn: async (): Promise<Tonight> => ({
      queued: await prefs.get<string | null>(`queued:${day}`, null),
      opened: (await prefs.get<string | null>(OPENED, null)) === day,
    }),
  });

  const put = useCallback(
    (next: Partial<Tonight>) =>
      qc.setQueryData<Tonight>([...tonightKey, day], (now) => ({
        queued: null,
        opened: false,
        ...now,
        ...next,
      })),
    [qc, day],
  );

  /** My answer is on this phone, waiting to leave (null: the server has it). */
  const keepAnswer = useCallback(
    async (text: string | null) => {
      if (!day) return;
      put({ queued: text });
      if (text === null) await prefs.remove(`queued:${day}`);
      else await prefs.set(`queued:${day}`, text);
    },
    [day, put],
  );

  const open = useCallback(() => {
    if (!day) return;
    put({ opened: true });
    void prefs.set(OPENED, day);
  }, [day, put]);

  return {
    /** False for the first instant only: the phone is still reading. */
    ready: !q.isPending,
    queued: q.data?.queued ?? null,
    opened: q.data?.opened ?? false,
    keepAnswer,
    open,
  };
}
