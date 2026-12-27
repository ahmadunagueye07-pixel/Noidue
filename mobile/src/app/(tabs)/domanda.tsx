// Domanda — la question du soir, la réponse scellée, la révélation à deux.
import { useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { todayKey, useGiochi, useReact, useSealAnswer, useToday } from '../../api/hooks';
import { JOIN_LIFTS_MS, lastTouch, playHearts } from '../../components/cuori';
import { ClockCounterClockwise, Heart, Quotes, WifiSlash } from '../../components/icons';
import { useToast } from '../../components/inizio';
import {
  ConfirmSeal,
  MySealedAnswer,
  QuestionHero,
  RevealedAnswers,
  SealedVeil,
} from '../../components/domanda';
import { SweetSheet } from '../../components/oggi';
import { DiscoverCard, EveningDone } from '../../components/rituale';
import { Row, RowCard } from '../../components/rows';
import { DomandaSkeleton } from '../../components/skeleton';
import { OfflineState } from '../../components/states';
import { Notice, PrimaryButton } from '../../components/ui';
import { WaitingPartner } from '../../components/waiting';
import { askReview } from '../../lib/ask-review';
import { onDay, shortItalianDate } from '../../lib/dates';
import { connectionLead, messageFor } from '../../lib/errors.it';
import { afterEvening } from '../../lib/frase';
import { buzz } from '../../lib/haptics';
import { REVIEW_DELAY_MS, shouldAskReview } from '../../lib/review';
import { domandaState, veilModel } from '../../lib/sealed';
import { prefs } from '../../lib/storage';
import { useReveal, useSentenceRead, useWeekHeart } from '../../state/fili';
import { useFreshOnFocus, usePull, useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
import { useSendTiPenso } from '../../state/ti-penso';
import { tonightKey, useTonight } from '../../state/tonight';
import { colors } from '../../theme/colors';

interface Draft {
  text: string;
  clientId: string;
}

interface LostAnswer {
  day: string;
  text: string;
  code: string;
}

export default function Domanda() {
  const insets = useSafeAreaInsets();
  const { me, queue } = useSession();
  const qc = useQueryClient();
  const today = useToday();
  const couple = useCouple().data;
  const seal = useSealAnswer();
  const toast = useToast({ tabs: true });
  const react = useReact();
  const played = !!useGiochi().data?.playedToday.length;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [sweetOpen, setSweetOpen] = useState(false);
  const [lost, setLost] = useState<LostAnswer | null>(null);

  const t = today.data;
  const { ready, queued, opened, keepAnswer } = useTonight(t?.day);
  const myName = couple?.me.firstName ?? me?.firstName ?? '';
  const partner = couple?.partner?.firstName ?? t?.partner.firstName ?? 'il tuo partner';
  const state = t ? domandaState(t) : null;
  // The heart comes once my answer is sealed. At the opening, tonight's threads
  // wait for the two halves that meet above them.
  const myText = t?.mine?.text ?? queued;
  const heart = useWeekHeart(
    state === 'revealed' ? (opened ? JOIN_LIFTS_MS : null) : myText ? 600 : null,
  );
  const discover = useReveal(t?.day);
  const sentence = useSentenceRead(t?.sentence?.week);
  const shown = useShownError(today);
  useFreshOnFocus();
  const err = shown instanceof ApiError ? shown.code : shown ? 'UNKNOWN' : null;
  const alone = err === 'COUPLE_INCOMPLETE' || couple?.status === 'WAITING';

  // Brouillon gardé sur le téléphone, par jour, avec son clientId (pas de doublon au renvoi).
  useEffect(() => {
    if (!t?.question) return;
    void prefs
      .get<Draft | null>(`draft:${t.day}`, null)
      .then((d) => setDraft(d ?? { text: '', clientId: Crypto.randomUUID() }));
  }, [t?.day, t?.question]);

  const updateDraft = (text: string) => {
    if (!t || !draft) return;
    const next = { ...draft, text };
    setDraft(next);
    void prefs.set(`draft:${t.day}`, next);
  };

  // Ce que la file hors ligne a pu changer : réponse partie, ou refusée (rendue au brouillon).
  const reloadLocal = useCallback(async () => {
    setLost(await prefs.get<LostAnswer | null>('lostAnswer', null));
    if (!t?.day) return;
    await qc.refetchQueries({ queryKey: tonightKey });
    const d = await prefs.get<Draft | null>(`draft:${t.day}`, null);
    if (d) setDraft(d);
  }, [t?.day, qc]);

  useFocusEffect(
    useCallback(() => {
      void reloadLocal();
    }, [reloadLocal]),
  );

  const dismissLost = () => {
    setLost(null);
    void prefs.remove('lostAnswer');
  };

  // Attente de l'autre : on regarde toutes les 3 s tant que l'écran est ouvert.
  useFocusEffect(
    useCallback(() => {
      if (state !== 'waiting' && !queued) return;
      const id = setInterval(() => {
        void queue
          .flush()
          .then(reloadLocal)
          // On a slow network the last question is still on its way: asking
          // again must not cancel it, or no answer would ever arrive.
          .then(() => qc.invalidateQueries({ queryKey: todayKey }, { cancelRefetch: false }));
      }, 3000);
      return () => clearInterval(id);
    }, [state, queued, queue, qc, reloadLocal]),
  );

  // Une réponse en file part dès que le serveur la connaît.
  useEffect(() => {
    if (t?.mine && queued) void keepAnswer(null);
  }, [t?.mine, queued, keepAnswer]);

  // A happy moment, a week in: the phone's own window, once (lib/ask-review.ts).
  const flameDays = t?.flame?.days ?? 0;
  useFocusEffect(
    useCallback(() => {
      const revealed = state === 'revealed' && opened;
      if (!shouldAskReview({ revealed, flameDays, asked: false })) return;
      const id = setTimeout(() => void askReview(), REVIEW_DELAY_MS);
      return () => clearTimeout(id);
    }, [state, opened, flameDays]),
  );

  const doSeal = () => {
    if (!t || !draft?.text.trim()) return;
    seal.mutate(
      { day: t.day, text: draft.text.trim(), clientId: draft.clientId },
      {
        onSuccess: (r) => {
          setConfirm(false);
          buzz();
          if (r === 'QUEUED') void keepAnswer(draft.text.trim());
          void prefs.remove(`draft:${t.day}`);
        },
        onError: (e) => {
          setConfirm(false);
          const code = e instanceof ApiError ? e.code : 'UNKNOWN';
          if (code === 'ALREADY_SEALED') void qc.invalidateQueries({ queryKey: todayKey });
          toast.show(messageFor(code));
        },
      },
    );
  };

  const tiPenso = useSendTiPenso(partner, toast.show);
  const offline = err === 'OFFLINE' || !!queued;
  const refresh = async () => {
    await queue.flush();
    await today.refetch();
  };
  const pull = usePull(refresh);

  const tiPensoButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: tiPenso.busy, disabled: tiPenso.busy }}
      disabled={tiPenso.busy}
      onPress={tiPenso.send}
      style={({ pressed }) => [styles.afterBtn, (pressed || tiPenso.busy) && { opacity: 0.75 }]}
    >
      <Heart size={18} color={colors.bordeaux} />
      <Text style={styles.afterText}>Manda un «Ti penso»</Text>
    </Pressable>
  );

  let body: React.ReactNode = null;
  if (alone) {
    body = <WaitingPartner />;
  } else if (!t) {
    body =
      err && err !== 'OFFLINE' ? (
        <View style={{ marginTop: 16 }}>
          <Notice text={messageFor(err)} action="Riprova" onAction={refresh} />
        </View>
      ) : err ? (
        <OfflineState onRetry={refresh} />
      ) : (
        <DomandaSkeleton />
      );
  } else if (state === 'morning') {
    body = (
      <QuestionHero
        text={`Arriva stasera, alle ${t.ritualTime}.`}
        footer="Una domanda al giorno · Stasera tocca a voi due."
      />
    );
  } else if (t.question) {
    const model = veilModel(t, partner);
    // Both are in, and nobody has looked yet: the question goes on the invitation.
    const invited = state === 'revealed' && ready && !opened;
    body = (
      <>
        {t.mood?.mine && state !== 'revealed' ? (
          <View style={styles.ritualPill}>
            <Text style={styles.ritualPillText}>Il rituale · 2 di 3</Text>
          </View>
        ) : null}
        {invited ? (
          <DiscoverCard
            question={t.question.testo}
            me={myName}
            partner={partner}
            onOpen={discover}
          />
        ) : state === 'revealed' ? null : (
          <QuestionHero
            text={t.question.testo}
            footer="360 domande, una al giorno · Oggi tocca a voi due."
            weave={myText !== null ? heart?.weave : undefined}
          />
        )}

        {state === 'todo' && !queued ? (
          <>
            <View style={styles.answerBox}>
              <TextInput
                value={draft?.text ?? ''}
                onChangeText={updateDraft}
                placeholder="La tua risposta…"
                placeholderTextColor={colors.soft}
                accessibilityLabel="La tua risposta"
                multiline
                maxLength={5000}
                textAlignVertical="top"
                style={styles.textarea}
              />
              <Text style={styles.answerHint}>Non c'è una risposta giusta. C'è la vostra.</Text>
            </View>
            <PrimaryButton
              label="Salva la mia risposta"
              dimmed={!draft?.text.trim()}
              onPress={() => draft?.text.trim() && setConfirm(true)}
              style={{ marginTop: 14 }}
            />
            <Text style={styles.sealNote}>Una volta salvata, resta sigillata.</Text>
          </>
        ) : null}

        {myText && state !== 'revealed' ? <MySealedAnswer me={myName} text={myText} /> : null}
        {state !== 'revealed' ? <SealedVeil partner={partner} model={model} /> : null}
        {myText && state !== 'revealed' ? tiPensoButton : null}

        {state === 'revealed' && opened && t.mine && t.partner.text !== undefined ? (
          <>
            <RevealedAnswers
              question={t.question.testo}
              weave={heart?.weave}
              me={myName}
              mine={t.mine.text}
              partner={partner}
              theirs={t.partner.text}
              reactions={t.reactions}
              onReact={(kind) => {
                if (kind === 'CUORE') playHearts({ kind: 'burst', from: lastTouch() });
                react.mutate(
                  { day: t.day, kind },
                  {
                    onError: (e) =>
                      toast.show(messageFor(e instanceof ApiError ? e.code : 'UNKNOWN')),
                  },
                );
              }}
            />
            {tiPensoButton}
            <EveningDone
              today={t}
              played={played}
              onGame={() => router.push('/(tabs)/giochi')}
              onHeart={
                // Both have answered: on the last evening, the heart is finished.
                t.day === t.week[6]?.day
                  ? () =>
                      router.push({ pathname: '/cuori/[week]', params: { week: t.week[0]!.day } })
                  : undefined
              }
              sentence={
                sentence.known
                  ? afterEvening(
                      t.sentence,
                      couple?.partner?.firstName || t.partner.firstName || '',
                      sentence.read,
                    )
                  : null
              }
              onSentence={() => router.push('/frase')}
            />
          </>
        ) : null}
      </>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior="padding">
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 16 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={colors.terracotta}
          />
        }
      >
        <View style={styles.head}>
          <Text style={styles.label}>Domanda del giorno</Text>
          {t?.question ? (
            <Text style={styles.meta}>{`N° ${t.question.numero} · Tema: ${t.question.tema}`}</Text>
          ) : null}
        </View>
        <View style={styles.rule} />
        {offline && t && !alone ? (
          <View style={{ marginTop: 12 }}>
            <Notice
              icon={WifiSlash}
              text={`${connectionLead(shown)} · La tua risposta resta salvata sul telefono e parte da sola.`}
              action="Riprova"
              onAction={refresh}
            />
          </View>
        ) : null}
        {lost ? (
          <View style={{ marginTop: 12 }}>
            <Notice
              text={
                lost.day === t?.day
                  ? `La tua risposta non è partita. ${messageFor(lost.code)} L'abbiamo rimessa qui sotto: puoi sigillarla di nuovo.`
                  : `La tua risposta ${onDay('del', shortItalianDate(lost.day))} non è partita in tempo: «${lost.text.slice(0, 80)}${lost.text.length > 80 ? '…' : ''}»`
              }
              action="Ho capito"
              onAction={dismissLost}
            />
          </View>
        ) : null}
        {body}
        {alone ? null : (
          <RowCard style={{ marginTop: 18 }}>
            <Row
              icon={ClockCounterClockwise}
              title="Le vostre risposte passate"
              line={pastLine(t?.couple.evenings ?? 0)}
              onPress={() => router.push('/domanda/archivio')}
            />
            <Row
              icon={Quotes}
              tint="sage"
              title="Una domanda dolce"
              line="Da fare a voce, quando avete due minuti."
              onPress={() => setSweetOpen(true)}
            />
          </RowCard>
        )}
      </ScrollView>
      <ConfirmSeal
        open={confirm}
        busy={seal.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={doSeal}
      />
      <SweetSheet
        open={sweetOpen}
        onClose={() => setSweetOpen(false)}
        partner={partner}
        onSend={(q) => {
          setSweetOpen(false);
          void Share.share({ message: q });
        }}
      />
      {toast.node}
    </KeyboardAvoidingView>
  );
}

function pastLine(evenings: number): string {
  if (!evenings) return 'Le prime arriveranno qui.';
  return evenings === 1 ? 'Una serata, da rileggere.' : `${evenings} serate, da rileggere.`;
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 28 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  label: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.bordeaux,
  },
  meta: { fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.soft },
  rule: { marginTop: 10, height: 1, backgroundColor: 'rgba(201,168,106,.55)' },
  ritualPill: {
    marginTop: 12,
    alignSelf: 'center',
    height: 30,
    paddingHorizontal: 14,
    borderRadius: 15,
    backgroundColor: colors.bordeaux,
    justifyContent: 'center',
  },
  ritualPillText: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 12,
    letterSpacing: 0.5,
    color: colors.cream,
  },
  answerBox: {
    marginTop: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.creamWarm,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.5)',
  },
  textarea: {
    minHeight: 104,
    padding: 0,
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    lineHeight: 24,
    color: colors.ink,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  answerHint: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(201,168,106,.3)',
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    color: colors.soft,
  },
  sealNote: {
    marginTop: 8,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 12,
    color: colors.soft,
  },
  afterBtn: {
    marginTop: 14,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.6)',
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  afterText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
});
