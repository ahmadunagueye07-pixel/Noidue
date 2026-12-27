// « Ti penso », dans les deux sens : le mien part quand le serveur l'a reçu ;
// celui de l'autre arrive une seule fois, où que soit la personne dans l'app.
import { useEffect, useRef } from 'react';
import { ApiError } from '../api/client';
import { useTiPenso, useToday } from '../api/hooks';
import { ARRIVE_LIFTS_MS, lastTouch, playHearts } from '../components/cuori';
import { beatHeart } from '../components/filo';
import { isNewHeart } from '../lib/cuori';
import { messageFor } from '../lib/errors.it';
import { prefs } from '../lib/storage';
import { useLock } from '../lock/LockGate';

/** The last heart shown on this phone (ISO). */
const SEEN = 'cuore';

export function useSendTiPenso(partner: string, say: (text: string) => void) {
  const { mutate, isPending } = useTiPenso();
  const leaving = useRef(false);
  const send = () => {
    // One heart at a time: a second quick tap waits for nothing.
    if (leaving.current) return;
    leaving.current = true;
    const from = lastTouch();
    mutate(undefined, {
      onSuccess: () => {
        playHearts({ kind: 'send', from });
        say(`«Ti penso» inviato a ${partner}`);
      },
      onError: (e) => say(messageFor(e instanceof ApiError ? e.code : 'UNKNOWN')),
      onSettled: () => {
        leaving.current = false;
      },
    });
  };
  return { send, busy: isPending };
}

/** In the tabs, once: nothing to show, it only listens. */
export function HeartWatch({ partner }: { partner: string | null }) {
  const at = useToday().data?.tiPenso;
  const { open } = useLock();
  const name = useRef(partner);
  name.current = partner;
  useEffect(() => {
    // Behind the lock it would play for nobody: it waits for the app to open.
    if (!at || !open) return;
    let here = true;
    void prefs.get(SEEN, '').then((seen) => {
      if (!here || !isNewHeart(at, seen)) return;
      void prefs.set(SEEN, at);
      playHearts({ kind: 'arrive', text: `${name.current ?? 'Il tuo partner'} ti pensa` });
      // The woven heart is under that card: it takes the beat when the card lifts.
      setTimeout(beatHeart, ARRIVE_LIFTS_MS);
    });
    return () => {
      here = false;
    };
  }, [at, open]);
  return null;
}
