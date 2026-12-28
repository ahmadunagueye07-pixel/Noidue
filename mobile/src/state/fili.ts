// Le cœur de la semaine, pour ce téléphone. Chaque fil ne traverse qu'une fois
// sous les yeux de la personne, où qu'elle regarde le cœur : le téléphone se
// souvient de ceux qu'il a montrés, du dernier cœur fini et de la dernière
// phrase qu'il a ouverts.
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
  readyHeart,
  shownKeys,
  todayWeave,
  withoutEvening,
} from '../lib/settimana';
import { prefs } from '../lib/storage';
import { JOIN, sinceReveal } from '../lib/svelare';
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

/** When the two answers were opened, whatever the page they were opened from. */
let openedAt: number | null = null;

/** How far the opening is, for the page that shows it (lib/svelare.ts); null: nothing opens. */
export const revealing = () => sinceReveal(openedAt, Date.now());

/** The two answers open: the two halves meet, then tonight's threads cross under them. */
export function useReveal(day: string | undefined): () => void {
  const qc = useQueryClient();
  const still = useReducedMotion();
  const { open } = useTonight(day);
  return useCallback(() => {
    // Two quick taps are one.
    if (!day || revealing() !== null) return;
    playHearts({ kind: 'join' });
    const show = () => {
      qc.setQueriesData<string[]>(
        { queryKey: [SHOWN] },
        (keys) => keys && withoutEvening(keys, day),
      );
      open();
    };
    if (still) return show();
    openedAt = Date.now();
    // The page changes under the veil, never in sight.
    setTimeout(show, JOIN.covered);
  }, [day, open, qc, still]);
}

/** The Monday of the last heart, or sentence, opened on this phone; undefined while it reads. */
function useLastOpened(key: string): { last: string | undefined; keep: (week: string) => void } {
  const qc = useQueryClient();
  const { data: last } = useQuery({
    queryKey: [key],
    // The phone's own memory: no network needed, and read once.
    networkMode: 'always',
    staleTime: Infinity,
    retry: false,
    refetchInterval: false,
    queryFn: () => prefs.get<string>(key, ''),
  });
  const keep = useCallback(
    (week: string) => {
      if (last === undefined || week <= last) return;
      qc.setQueryData([key], week);
      void prefs.set(key, week);
    },
    [key, last, qc],
  );
  return { last, keep };
}

/** The last whole sentence read on this phone. */
const READ = 'fraseLetta';

/** `known`: the phone has read what it remembers; `read`: this week's sentence was opened here. */
export function useSentenceRead(week: string | undefined): {
  known: boolean;
  read: boolean;
  keep: (week: string) => void;
} {
  const { last, keep } = useLastOpened(READ);
  return { known: last !== undefined, read: !!week && !!last && week <= last, keep };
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
  const week = t?.week[0]?.day;
  const sentence = useSentenceRead(week);
  const role = couple?.me.role ?? 'CREATOR';
  const me = couple?.me.firstName ?? '';
  const partner = couple?.partner?.firstName ?? t?.partner.firstName ?? '';
  const written = queued !== null;

  const heart = useMemo((): WeekHeart | null => {
    if (!t) return null;
    const mine = mySide(role);
    const names = mine === 'left' ? { left: me, right: partner } : { left: partner, right: me };
    const weave = todayWeave(t, role, written, sentence.read);
    return {
      mine,
      weave,
      said: heartSaid(heartDays(t, role, written), t.day, firstDay(t), names, weave.hem),
    };
  }, [t, role, me, partner, written, sentence.read]);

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

  const reading = !ready || !sentence.known || shown.isPending;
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

/** The last finished heart opened on this phone. */
const SEEN = 'cuoreVisto';

/**
 * The finished heart that this phone has not opened yet, announced on Oggi.
 * `known`: the phone has read what it remembers, so that null means « none ».
 */
export function useReadyHeart(): {
  week: string | null;
  known: boolean;
  seen: (week: string) => void;
} {
  const t = useToday().data;
  const tonight = useTonight(t?.day);
  const { last, keep: seen } = useLastOpened(SEEN);
  const ready = t ? readyHeart(t, tonight.opened) : null;
  return {
    week: ready && last !== undefined && ready > last ? ready : null,
    known: last !== undefined && (!t || tonight.ready),
    seen,
  };
}
