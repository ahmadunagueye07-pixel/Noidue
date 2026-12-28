// Domanda — la question du soir. On y répond à part, on attend, puis les deux
// réponses s'ouvrent ensemble. Une chose à la fois : la question, puis le champ,
// puis ce qui se passe ensuite.
import { useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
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
import { lastTouch, playHearts } from '../../components/cuori';
import {
  AnswerField,
  Arrives,
  Asked,
  ConfirmSeal,
  MySealedAnswer,
  NotYet,
  RevealedAnswers,
  SealedHead,
  SealedVeil,
} from '../../components/domanda';
import { ClockCounterClockwise, Heart, Quotes, WifiSlash } from '../../components/icons';
import { useToast } from '../../components/inizio';
import { SweetSheet } from '../../components/oggi';
import { DiscoverCard, EveningDone, useHomeSpacing } from '../../components/rituale';
import { Row, RowCard } from '../../components/rows';
import { DomandaSkeleton } from '../../components/skeleton';
import { OfflineState } from '../../components/states';
import { RitualSteps } from '../../components/steps';
import { useTyping } from '../../components/typing';
import { Notice, OutlineButton, PrimaryButton, TextButton } from '../../components/ui';
import { WaitingPartner } from '../../components/waiting';
import { askReview } from '../../lib/ask-review';
import { onDay, shortItalianDate } from '../../lib/dates';
import { connectionLead, messageFor } from '../../lib/errors.it';
import { afterEvening } from '../../lib/frase';
import { buzz } from '../../lib/haptics';
import { REVIEW_DELAY_MS, shouldAskReview } from '../../lib/review';
import { onQuestion, questionMeta, ritualView } from '../../lib/rituale';
import { domandaState, phaseOf, sealText, veilModel } from '../../lib/sealed';
import { questionSize, writingSize } from '../../lib/settimana';
import { prefs } from '../../lib/storage';
import { JOIN, REVEAL } from '../../lib/svelare';
import { useReveal, useSentenceRead, useWeekHeart } from '../../state/fili';
import { useFreshOnFocus, usePull, useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
import { useSendTiPenso } from '../../state/ti-penso';
import { tonightKey, useTonight } from '../../state/tonight';
import { colors } from '../../theme/colors';
import { font, type } from '../../theme/type';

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
  const { tight } = useHomeSpacing();
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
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
    state === 'revealed'
      ? opened
        ? REVEAL.threads - JOIN.covered
        : null
      : myText !== null
        ? 600
        : null,
  );
  const discover = useReveal(t?.day);
  const sentence = useSentenceRead(t?.sentence?.week);
  const shown = useShownError(today);
  useFreshOnFocus();
  const err = shown instanceof ApiError ? shown.code : shown ? 'UNKNOWN' : null;
  const alone = err === 'COUPLE_INCOMPLETE' || couple?.status === 'WAITING';

  const phase = alone ? null : phaseOf(state, { ready, queued: queued !== null, opened });
  const { focused, typing, onFocus, onBlur } = useTyping(phase === 'write');
  // What comes next begins at the top, and so does the question once I write.
  useEffect(() => {
    page.current?.scrollTo({ y: 0, animated: false });
  }, [phase, typing]);
  // A page that opens on something shows it; what happens on it comes in.
  const settled = useRef(false);
  useEffect(() => {
    if (phase) settled.current = true;
  }, [phase]);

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

  const written = !!draft?.text.trim();
  const askSeal = () => {
    // Nothing yet: the button shows where to begin.
    if (!written) return field.current?.focus();
    Keyboard.dismiss();
    setConfirm(true);
  };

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
  } else if (phase === 'morning') {
    body = (
      <NotYet
        title={`Arriva stasera, alle ${t.ritualTime}.`}
        line="Una sola, per voi due. Vi avvisiamo noi quando è ora."
      />
    );
  } else if (phase && t.question) {
    const view = ritualView(t, partner, {
      queued: queued !== null,
      opened,
      played,
      tomorrow: couple?.ritualTime,
    });
    body = (
      <>
        {typing || phase === 'open' ? null : (
          <RitualSteps steps={onQuestion(view.steps)} tone="light" />
        )}
        <Arrives
          key={phase}
          delay={settled.current && phase !== 'open' ? 0 : null}
          style={typing && styles.fills}
        >
          {phase === 'write' ? (
            <>
              <Text
                accessibilityRole="header"
                style={[
                  styles.question,
                  typing
                    ? [writingSize(t.question.testo), { marginTop: 0 }]
                    : questionSize(t.question.testo, tight),
                ]}
              >
                {t.question.testo}
              </Text>
              {typing ? null : <Text style={styles.line}>{view.line}</Text>}
              <AnswerField
                ref={field}
                value={draft?.text ?? ''}
                onChangeText={updateDraft}
                focused={focused}
                fills={typing}
                onFocus={onFocus}
                onBlur={onBlur}
              />
              <PrimaryButton
                label="Sigilla la mia risposta"
                dimmed={!written}
                onPress={askSeal}
                style={{ marginTop: typing ? 10 : 14 }}
              />
              {typing ? null : (
                <Text style={styles.note}>Non c'è una risposta giusta. C'è la vostra.</Text>
              )}
            </>
          ) : phase === 'sealed' ? (
            <>
              <SealedHead weave={heart?.weave} title={view.title} line={view.line} />
              <OutlineButton
                label="Manda un «Ti penso»"
                icon={Heart}
                busy={tiPenso.busy}
                onPress={tiPenso.send}
                style={{ marginTop: 16 }}
              />
              <Asked question={t.question.testo} />
              {myText !== null ? <MySealedAnswer me={myName} text={myText} /> : null}
              <SealedVeil partner={partner} model={veilModel(t, partner)} />
            </>
          ) : phase === 'invited' ? (
            <DiscoverCard
              question={t.question.testo}
              me={myName}
              partner={partner}
              onOpen={discover}
            />
          ) : t.mine && t.partner.text !== undefined ? (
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
            >
              <EveningDone
                today={t}
                tomorrow={couple?.ritualTime ?? t.ritualTime}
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
              <TextButton
                label="Manda un «Ti penso»"
                icon={Heart}
                onPress={tiPenso.send}
                style={{ marginTop: 10, alignSelf: 'center' }}
              />
            </RevealedAnswers>
          ) : null}
        </Arrives>
      </>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior="padding">
      <ScrollView
        ref={page}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + (typing ? 8 : 16) },
          typing && styles.writing,
        ]}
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
        {typing ? null : (
          <>
            <View style={styles.top}>
              <Text style={styles.label}>La domanda di stasera</Text>
              {phase && t?.question ? (
                <Text style={styles.meta}>{questionMeta(t.question)}</Text>
              ) : null}
            </View>
            {offline && t && !alone ? (
              <View style={{ marginTop: 12 }}>
                <Notice
                  icon={WifiSlash}
                  text={
                    // Once sealed, the page says it in full just below.
                    phase === 'sealed'
                      ? connectionLead(shown)
                      : `${connectionLead(shown)} · La tua risposta resta salvata sul telefono e parte da sola.`
                  }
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
          </>
        )}
        {body}
        {alone || typing ? null : (
          <RowCard style={{ marginTop: 22 }}>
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
        text={t ? sealText(t, partner) : ''}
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
  // As tall as what the keyboard leaves: the answer takes the room, the button stays in sight.
  writing: { flexGrow: 1, paddingBottom: 10 },
  fills: { flexGrow: 1, flexShrink: 1 },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  label: { ...type.textBold, color: colors.bordeaux },
  meta: { ...type.small, color: colors.soft },
  question: {
    fontFamily: font.said,
    fontVariant: ['lining-nums'],
    marginTop: 14,
    color: colors.bordeaux,
  },
  line: { ...type.body, marginTop: 8, color: colors.inkSoft },
  note: { ...type.small, marginTop: 10, textAlign: 'center', color: colors.soft },
});
