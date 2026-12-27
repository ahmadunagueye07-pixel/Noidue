// La frase a metà — une page, trois moments : j'écris ma moitié sans voir
// l'autre, j'attends la sienne, et la phrase se découvre entière.
import { useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../api/client';
import { useShareSentence } from '../api/heart-hooks';
import { todayKey, useSealHalf, useToday } from '../api/hooks';
import type { SentenceDTO } from '../api/types';
import { JOIN_LIFTS_MS, playHearts } from '../components/cuori';
import {
  HalfCard,
  HalfInput,
  HalfText,
  MyHalf,
  SealedHalf,
  WholeSentence,
} from '../components/frase';
import { CaretLeft, Images, LockSimple, WifiSlash } from '../components/icons';
import { useToast } from '../components/inizio';
import { useReducedMotion } from '../components/motion';
import { useEdges } from '../components/page';
import { Row, RowCard } from '../components/rows';
import { ConfirmSheet } from '../components/sheet';
import { Bone, Pulse } from '../components/skeleton';
import { OfflineState } from '../components/states';
import { Notice, OutlineButton, PrimaryButton } from '../components/ui';
import { connectionLead, messageFor } from '../lib/errors.it';
import {
  canSeal,
  fraseError,
  noteUnder,
  sealText,
  sentenceState,
  signature,
  starterShown,
  whoWrites,
} from '../lib/frase';
import { buzz } from '../lib/haptics';
import { diPartner } from '../lib/italian';
import { mySide } from '../lib/settimana';
import { prefs } from '../lib/storage';
import { useLock } from '../lock/LockGate';
import { useSentenceRead } from '../state/fili';
import { useFreshOnFocus, useShownError } from '../state/live';
import { useCouple, useSession } from '../state/session';
import { colors } from '../theme/colors';

/** What I am writing, kept on the phone with the mark of its sending. */
interface Draft {
  week: string;
  text: string;
  clientId: string;
}
const DRAFT = 'draft:frase';

/** While I look at my sealed half, the other one is asked for this often. */
const WAIT_POLL_MS = 4_000;
/** The veil of the two halves is over the page: it can change under it. */
const VEIL_MS = 200;

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'UNKNOWN');

export default function Frase() {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const looking = useIsFocused();
  const still = useReducedMotion();
  const { open: unlocked } = useLock();
  const { me, signedIn } = useSession();
  const couple = useCouple().data;
  const today = useToday();
  const t = today.data;
  const s = t?.sentence ?? null;
  const state = s && sentenceState(s);
  const { known, read, keep } = useSentenceRead(s?.week);
  const seal = useSealHalf();
  const toast = useToast();
  const shown = useShownError(today);
  useFreshOnFocus();
  const err = shown ? codeOf(shown) : null;

  const partner = couple?.partner?.firstName || t?.partner.firstName || '';
  const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/oggi'));
  // A notification can open this page with nothing beneath it: without a session, or
  // without their space any more, it is for the tabs to say where to go.
  const gone = !signedIn || couple === null || !!couple?.closed;
  useEffect(() => {
    if (gone) router.dismissTo('/(tabs)/oggi');
  }, [gone]);

  // ── Whole: discovered once, then simply read again ─────────────────────
  // It stays on this page past midnight on Sunday, until another one is given.
  const [opened, setOpened] = useState<{ sentence: SentenceDTO; now: boolean } | null>(null);
  const whole = s?.whole ? s : null;
  if (opened && s && s.week !== opened.sentence.week) setOpened(null);
  else if (whole && read && !opened) setOpened({ sentence: whole, now: false });
  const toDiscover = whole && known && !read && !opened ? whole : null;
  useEffect(() => {
    if (!toDiscover || !looking || !unlocked) return;
    playHearts({ kind: 'join' });
    const id = setTimeout(
      () => {
        setOpened({ sentence: toDiscover, now: true });
        keep(toDiscover.week);
      },
      still ? 0 : VEIL_MS,
    );
    return () => clearTimeout(id);
  }, [toDiscover, looking, unlocked, still, keep]);

  // ── My half ────────────────────────────────────────────────────────────
  const writing = state === 'write' ? s!.week : null;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!writing) return;
    void prefs.get<Draft | null>(DRAFT, null).then((kept) =>
      setDraft((now) => {
        if (now?.week === writing) return now;
        if (kept?.week === writing) return kept;
        return { week: writing, text: '', clientId: Crypto.randomUUID() };
      }),
    );
  }, [writing]);
  const write = (text: string) => {
    if (!draft) return;
    const next = { ...draft, text };
    setDraft(next);
    void prefs.set(DRAFT, next);
  };
  const ready = !!draft && draft.week === writing && canSeal(draft.text);

  // Two quick taps arrive before the button knows it is busy.
  const sending = useRef(false);
  const onSeal = async () => {
    if (!draft || !ready || sending.current) return;
    sending.current = true;
    try {
      const { week, text, clientId } = draft;
      await seal.mutateAsync({ week, text: text.trim(), clientId });
      buzz();
      void prefs.remove(DRAFT);
    } catch (e) {
      // Sealed elsewhere, or its week went by: the page follows the server.
      if (codeOf(e) !== 'OFFLINE') void qc.invalidateQueries({ queryKey: todayKey });
      toast.show(fraseError(codeOf(e)));
    } finally {
      sending.current = false;
      setConfirm(false);
    }
  };

  // The partner writes while I look: it opens by itself.
  useFocusEffect(
    useCallback(() => {
      if (state !== 'waiting') return;
      const id = setInterval(
        // On a slow network the last question is still on its way: it goes on.
        () => void qc.invalidateQueries({ queryKey: todayKey }, { cancelRefetch: false }),
        WAIT_POLL_MS,
      );
      return () => clearInterval(id);
    }, [state, qc]),
  );

  if (opened) {
    const { sentence, now } = opened;
    return (
      <Whole
        sentence={sentence}
        after={now && !still ? JOIN_LIFTS_MS - VEIL_MS : 0}
        signed={signature(
          mySide(couple?.me.role ?? 'CREATOR'),
          couple?.me.firstName || me?.firstName || '',
          partner,
          sentence.whole!.day,
        )}
        onBack={close}
      />
    );
  }

  let body: ReactNode = null;
  if (!t) {
    body = !err ? (
      <Pulse style={{ marginTop: 20, gap: 14 }}>
        <Bone h={16} w="80%" />
        <Bone h={132} r={20} style={{ marginTop: 6 }} />
        <Bone h={56} />
      </Pulse>
    ) : err === 'OFFLINE' ? (
      <OfflineState onRetry={() => today.refetch()} />
    ) : (
      <View style={{ marginTop: 20 }}>
        <Notice
          text={messageFor(err)}
          action="Riprova"
          onAction={() => today.refetch().then(() => undefined)}
        />
      </View>
    );
  } else if (!s) {
    body = (
      <>
        <Text style={styles.lead}>
          {`Arriva ogni mercoledì sera: una metà per te, una per ${partner || 'il tuo partner'}.`}
        </Text>
        <RowCard style={{ marginTop: 20 }}>
          <Row
            icon={Images}
            title="I vostri cuori"
            line="Le frasi che avete scritto sono lì, ognuna con la sua settimana."
            onPress={() => router.dismissTo('/cuori')}
          />
        </RowCard>
      </>
    );
  } else if (state === 'write') {
    body = (
      <>
        <Text style={styles.lead}>
          {`${whoWrites(s, partner)} Le due metà si scoprono insieme.`}
        </Text>
        {s.partnerSealed ? (
          <SealedHalf first={!s.first} text={`La metà ${diPartner(partner)} è già sigillata.`} />
        ) : null}
        <HalfCard starter={starterShown(s)}>
          <HalfInput starter={starterShown(s)} value={draft?.text ?? ''} onChange={write} />
        </HalfCard>
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          {noteUnder(s, partner, draft?.text ?? '')}
        </Text>
        <PrimaryButton
          label="Sigilla la mia metà"
          icon={LockSimple}
          dimmed={!ready}
          onPress={() => ready && setConfirm(true)}
          style={{ marginTop: 18 }}
        />
        {s.partnerSealed ? null : (
          <View style={{ marginTop: 34 }}>
            <MyHalf first={s.first} />
          </View>
        )}
      </>
    );
  } else if (state === 'waiting') {
    body = (
      <>
        <Text style={styles.lead}>
          {`Appena ${partner || 'il tuo partner'} avrà scritto la sua, la frase si apre intera. Puoi chiudere: ti avvisiamo noi.`}
        </Text>
        {err === 'OFFLINE' ? (
          <View style={{ marginTop: 16 }}>
            <Notice
              icon={WifiSlash}
              text={`${connectionLead(shown)} · Si aggiorna da sola appena torna la rete.`}
              action="Riprova"
              onAction={() => today.refetch().then(() => undefined)}
            />
          </View>
        ) : null}
        <HalfCard starter={starterShown(s)}>
          <HalfText text={s.mine!} />
        </HalfCard>
        <View style={{ marginTop: 30, marginBottom: 30 }}>
          <MyHalf first={s.first} />
        </View>
        <OutlineButton label="Chiudi" onPress={close} />
      </>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior="padding">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 28,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Indietro"
          onPress={close}
          style={styles.back}
        >
          <CaretLeft size={22} color={colors.bordeaux} />
        </Pressable>
        {/* Whole, the veil is about to fall: nothing is said before it. */}
        {state === 'whole' ? null : (
          <Text accessibilityRole="header" style={styles.title}>
            {state === 'waiting' ? 'La tua metà è sigillata' : 'La frase a metà'}
          </Text>
        )}
        {body}
      </ScrollView>
      {s && state === 'write' ? (
        <ConfirmSheet
          open={confirm}
          onClose={() => setConfirm(false)}
          title="Sigilliamo la tua metà?"
          text={sealText(s, partner)}
          confirm="Sigilla la mia metà"
          cancel="Rileggo ancora"
          busy={seal.isPending}
          onConfirm={() => void onSeal()}
        />
      ) : null}
      {toast.node}
    </KeyboardAvoidingView>
  );
}

/** The sentence, whole: kept with the heart of its week, or shared. */
function Whole({
  sentence,
  after,
  signed,
  onBack,
}: {
  sentence: SentenceDTO;
  /** How long the veil stays over it; 0 when it is only read again. */
  after: number;
  signed: string;
  onBack: () => void;
}) {
  const looking = useIsFocused();
  const share = useShareSentence(sentence.week);
  const toast = useToast();
  useEdges(colors.bordeaux);
  const [unveiled, setUnveiled] = useState(!after);
  useEffect(() => {
    if (!after) return;
    const id = setTimeout(() => setUnveiled(true), after);
    return () => clearTimeout(id);
  }, [after]);
  return (
    <>
      {/* The clock and the battery, on the bordeaux. */}
      {looking && unveiled ? <StatusBar style="light" /> : null}
      <WholeSentence
        text={sentence.whole!.text}
        signed={signed}
        unveiled={unveiled}
        sharing={share.isPending}
        onBack={onBack}
        onKeep={() =>
          router.dismissTo({ pathname: '/cuori/[week]', params: { week: sentence.week } })
        }
        onShare={() =>
          share.mutate(undefined, { onError: (e) => toast.show(messageFor(codeOf(e))) })
        }
      />
      {toast.node}
    </>
  );
}

const styles = StyleSheet.create({
  back: {
    marginLeft: -12,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginTop: 4,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 32,
    lineHeight: 35,
    color: colors.bordeaux,
  },
  lead: {
    marginTop: 8,
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    lineHeight: 23,
    color: colors.inkSoft,
  },
  note: {
    marginTop: 8,
    marginLeft: 4,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.soft,
  },
});
