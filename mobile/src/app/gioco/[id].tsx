// Une partie à deux, en plein écran (maquette 06 « Partita »). Chacun joue sa
// part à son rythme et la scelle ; les deux s'ouvrent ensemble. L'écran suit
// le serveur : ma part, l'attente, le second geste, la découverte.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { ApiError } from '../../api/client';
import {
  useChooseInPartita,
  usePartita,
  useSealPart,
  useSeenPartita,
  useStartPartita,
} from '../../api/hooks';
import { WifiSlash } from '../../components/icons';
import { GameFrame, PartitaSkeleton, type Names } from '../../components/partita';
import { Cards, Guess, Reveal, Waiting } from '../../components/partita-open';
import { Play } from '../../components/partita-play';
import { OfflineState } from '../../components/states';
import { Notice, PrimaryButton } from '../../components/ui';
import { connectionLead, messageFor } from '../../lib/errors.it';
import { buzz } from '../../lib/haptics';
import { draftFor, draftKey, isWaiting, partBody, type PartDraft } from '../../lib/partita';
import { prefs } from '../../lib/storage';
import { useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : e ? 'UNKNOWN' : null);

export default function Gioco() {
  const { id, rivedi } = useLocalSearchParams<{ id: string; rivedi?: string }>();
  // Another game is another screen: nothing of the last one stays.
  return <Partita key={id} id={id} again={rivedi === '1'} />;
}

function Partita({ id, again }: { id: string; again: boolean }) {
  const { me } = useSession();
  const couple = useCouple().data;
  const names: Names = {
    me: couple?.me.firstName ?? me?.firstName ?? 'Tu',
    partner: couple?.partner?.firstName ?? 'chi ami',
  };
  const q = usePartita(id);
  const seal = useSealPart(id);
  const choose = useChooseInPartita(id);
  const seen = useSeenPartita(id);
  const start = useStartPartita();
  const [draft, setDraft] = useState<PartDraft | null>(null);
  const p = q.data;
  const shown = useShownError(q);
  const err = codeOf(shown);

  // What I had begun, before a call or a closed app.
  const playing = p?.state === 'PLAY';
  useEffect(() => {
    if (!p || !playing) return;
    void prefs
      .get<Partial<PartDraft> | null>(draftKey(id), null)
      .then((d) => setDraft((now) => now ?? draftFor(p, d)));
  }, [id, playing]);

  // The partner has just played while I was looking: it opens by itself.
  const waiting = !!p && isWaiting(p);
  const waited = useRef(false);
  useEffect(() => {
    if (waited.current && p && !waiting) buzz();
    waited.current = waiting;
  }, [waiting]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/giochi'));
  const onDraft = (patch: Partial<PartDraft>) => {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    void prefs.set(draftKey(id), next);
  };
  // Two quick taps arrive before the button knows it is busy.
  const sending = useRef(false);
  const once = async (send: () => Promise<unknown>) => {
    if (sending.current) return;
    sending.current = true;
    try {
      await send();
    } finally {
      sending.current = false;
    }
  };
  const onSeal = () =>
    once(async () => {
      if (!p || !draft) return;
      await seal.mutateAsync(partBody(p, draft));
      buzz();
      await prefs.remove(draftKey(id));
    });
  const onAnother = () =>
    void once(async () => {
      if (!p) return;
      const next = await start.mutateAsync({ gameId: p.gameId, again: true });
      router.replace(`/gioco/${next.id}`);
    }).catch(() => undefined);

  if (!p || (playing && !draft))
    return (
      <GameFrame label={p?.name ?? ''} onClose={close}>
        {!err ? (
          <PartitaSkeleton />
        ) : err === 'OFFLINE' ? (
          <OfflineState onRetry={() => q.refetch()} />
        ) : (
          <View style={{ gap: 16 }}>
            <Notice text={messageFor(err)} />
            <PrimaryButton label="Torna ai giochi" onPress={close} />
          </View>
        )}
      </GameFrame>
    );

  // What could not leave, and what the screen cannot learn meanwhile.
  const failed = codeOf(seal.error) ?? codeOf(choose.error) ?? codeOf(start.error);
  const notice = failed ? (
    <View style={{ marginBottom: 16 }}>
      <Notice text={messageFor(failed)} />
    </View>
  ) : err === 'OFFLINE' && waiting ? (
    <View style={{ marginBottom: 16 }}>
      <Notice
        icon={WifiSlash}
        text={`${connectionLead(shown)} · Si aggiorna da sola appena torna la rete.`}
        action="Riprova"
        onAction={() => q.refetch()}
      />
    </View>
  ) : null;
  const shared = { p, names, notice, onClose: close };
  const another = { onAnother, starting: start.isPending };

  if (playing)
    return (
      <>
        {/* A finger that starts at the edge of the sheet draws: it does not close the game. */}
        <Stack.Screen options={{ gestureEnabled: p.kind !== 'drawing' }} />
        <Play
          {...shared}
          draft={draft!}
          onDraft={onDraft}
          onSeal={onSeal}
          sealing={seal.isPending}
        />
      </>
    );
  if (p.kind === 'cards') return <Cards {...shared} {...another} />;
  if (waiting) return <Waiting {...shared} />;
  if (p.state === 'GUESS')
    return <Guess {...shared} onChoose={(c) => choose.mutate(c)} busy={choose.isPending} />;
  return <Reveal {...shared} {...another} again={again} onSeen={() => seen.mutate()} />;
}
