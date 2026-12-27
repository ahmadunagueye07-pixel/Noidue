// Le cœur de la semaine, pour ce téléphone. Chaque fil ne traverse qu'une fois
// sous les yeux de la personne, où qu'elle regarde le cœur : le téléphone se
// souvient de ceux qu'il a montrés.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { useToday } from '../api/hooks';
import { playHearts } from '../components/cuori';
import { useReducedMotion } from '../components/motion';
import type { Side, Weave } from '../lib/filo';
import {
  firstDay,
  heartDays,
  heartSaid,
  heldBack,
  mySide,
  shownKeys,
  todayWeave,
  withoutEvening,
} from '../lib/settimana';
import { prefs } from '../lib/storage';
import { useLock } from '../lock/LockGate';
import { useCouple } from './session';
import { useTonight } from './tonight';

/** The threads this phone has shown, for one week only. */
const SHOWN = 'fili';
interface Shown {
  week: string;
  keys: string[];
}

export interface WeekHeart {
  weave: Weave;
  mine: Side;
  /** What the colours say, for a screen reader. */
  said: string;
}

/** The two answers open: the two halves meet, then tonight's threads cross under them. */
export function useReveal(day: string | undefined): () => void {
  const qc = useQueryClient();
  const { open } = useTonight(day);
  return useCallback(() => {
    if (!day) return;
    playHearts({ kind: 'join' });
    qc.setQueriesData<string[]>({ queryKey: [SHOWN] }, (keys) => keys && withoutEvening(keys, day));
    open();
  }, [day, open, qc]);
}

/**
 * As this phone last showed it; then, `after` a moment under the person's eyes,
 * as it is. `after` null: no heart on this screen now, its threads keep waiting.
 * Null while the phone is still reading.
 */
export function useWeekHeart(after: number | null = 600): WeekHeart | null {
  const qc = useQueryClient();
  const looking = useIsFocused();
  const still = useReducedMotion();
  const { open } = useLock();
  const t = useToday().data;
  const couple = useCouple().data;
  const { ready, queued } = useTonight(t?.day);
  const role = couple?.me.role ?? 'CREATOR';
  const me = couple?.me.firstName ?? '';
  const partner = couple?.partner?.firstName ?? t?.partner.firstName ?? '';
  const written = queued !== null;

  const heart = useMemo((): WeekHeart | null => {
    if (!t) return null;
    const mine = mySide(role);
    const names = mine === 'left' ? { left: me, right: partner } : { left: partner, right: me };
    return {
      mine,
      weave: todayWeave(t, role, written),
      said: heartSaid(heartDays(t, role, written), t.day, firstDay(t), names),
    };
  }, [t, role, me, partner, written]);

  const week = t?.week[0]?.day;
  const shown = useQuery({
    queryKey: [SHOWN, week],
    enabled: !!week,
    // The phone's own memory: no network needed, and read once.
    networkMode: 'always',
    staleTime: Infinity,
    retry: false,
    refetchInterval: false,
    queryFn: async () => {
      const was = await prefs.get<Shown | null>(SHOWN, null);
      return was && was.week === week ? was.keys : [];
    },
  });

  const reading = !ready || shown.isPending;
  const keys = shown.data;
  const now = useMemo(
    () => (heart && !reading ? { ...heart, weave: heldBack(heart.weave, new Set(keys)) } : null),
    [heart, reading, keys],
  );

  const next = now && heart && now.weave !== heart.weave ? heart.weave : null;
  useEffect(() => {
    if (!next || !week || !looking || !open || after === null) return;
    const id = setTimeout(() => {
      const passed = shownKeys(next);
      qc.setQueryData<string[]>([SHOWN, week], passed);
      void prefs.set(SHOWN, { week, keys: passed } satisfies Shown);
    }, after);
    return () => clearTimeout(id);
  }, [next, week, looking, open, after, qc]);

  // Without motion nothing waits at the edge to be seen passing.
  return still ? now && heart : now;
}
