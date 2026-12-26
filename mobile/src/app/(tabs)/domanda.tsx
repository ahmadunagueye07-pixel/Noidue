// Domanda — la question du soir, la réponse scellée, la révélation à deux.
import { useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { todayKey, useReact, useSealAnswer, useTiPenso, useToday } from '../../api/hooks';
import { ClockCounterClockwise, Flame, Heart, WifiSlash } from '../../components/icons';
import { useToast } from '../../components/inizio';
import {
  ConfirmSeal,
  MySealedAnswer,
  QuestionHero,
  RevealedAnswers,
  SealedVeil,
} from '../../components/domanda';
import { DomandaSkeleton } from '../../components/skeleton';
import { OfflineState } from '../../components/states';
import { Notice, PrimaryButton, TextButton } from '../../components/ui';
import { WaitingPartner } from '../../components/waiting';
import { askReview } from '../../lib/ask-review';
import { shortItalianDate } from '../../lib/dates';
import { connectionLead, messageFor } from '../../lib/errors.it';
import { REVIEW_DELAY_MS, shouldAskReview } from '../../lib/review';
import { domandaState, veilModel } from '../../lib/sealed';
import { prefs } from '../../lib/storage';
import { usePull, useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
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
  const tiPenso = useTiPenso();
  const toast = useToast({ tabs: true });
  const react = useReact();
  const { rituale } = useLocalSearchParams<{ rituale?: string }>();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [queued, setQueued] = useState<string | null>(null);
  const [lost, setLost] = useState<LostAnswer | null>(null);

  const t = today.data;
  const myName = couple?.me.firstName ?? me?.firstName ?? '';
  const partner = couple?.partner?.firstName ?? t?.partner.firstName ?? 'il tuo partner';
  const state = t ? domandaState(t) : null;
  const shown = useShownError(today);
  const err = shown instanceof ApiError ? shown.code : shown ? 'UNKNOWN' : null;
  const alone = err === 'COUPLE_INCOMPLETE' || couple?.status === 'WAITING';

  // Brouillon gardé sur le téléphone, par jour, avec son clientId (pas de doublon au renvoi).
  useEffect(() => {
    if (!t?.question) return;
    void prefs
      .get<Draft | null>(`draft:${t.day}`, null)
      .then((d) => setDraft(d ?? { text: '', clientId: Crypto.randomUUID() }));
    void prefs.get<string | null>(`queued:${t.day}`, null).then(setQueued);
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
    setQueued(await prefs.get<string | null>(`queued:${t.day}`, null));
    const d = await prefs.get<Draft | null>(`draft:${t.day}`, null);
    if (d) setDraft(d);
  }, [t?.day]);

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
    if (t?.mine && queued) {
      setQueued(null);
      void prefs.remove(`queued:${t.day}`);
    }
  }, [t?.mine, t?.day, queued]);

  // A happy moment, a week in: the phone's own window, once (lib/ask-review.ts).
  const flameDays = t?.flame?.days ?? 0;
  useFocusEffect(
    useCallback(() => {
      if (!shouldAskReview({ revealed: state === 'revealed', flameDays, asked: false })) return;
      const id = setTimeout(() => void askReview(), REVIEW_DELAY_MS);
      return () => clearTimeout(id);
    }, [state, flameDays]),
  );

  const doSeal = () => {
    if (!t || !draft?.text.trim()) return;
    seal.mutate(
      { day: t.day, text: draft.text.trim(), clientId: draft.clientId },
      {
        onSuccess: (r) => {
          setConfirm(false);
          if (Platform.OS !== 'web')
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          if (r === 'QUEUED') {
            setQueued(draft.text.trim());
            void prefs.set(`queued:${t.day}`, draft.text.trim());
          }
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

  const sendTiPenso = () =>
    tiPenso.mutate(undefined, {
      onSuccess: () => toast.show(`«Ti penso» inviato a ${partner}`),
      onError: (e) => toast.show(messageFor(e instanceof ApiError ? e.code : 'UNKNOWN')),
    });

  const offline = err === 'OFFLINE' || !!queued;
  const refresh = async () => {
    await queue.flush();
    await today.refetch();
  };
  const pull = usePull(refresh);
  const ritual = rituale === '1';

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
      <>
        <QuestionHero
          text={`Arriva stasera, alle ${t.ritualTime}.`}
          footer="Una domanda al giorno · Stasera tocca a voi due."
        />
      </>
    );
  } else if (t.question) {
    const model = veilModel(t, partner);
    const myText = t.mine?.text ?? queued;
    body = (
      <>
        {ritual && state !== 'revealed' ? (
          <View style={styles.ritualPill}>
            <Text style={styles.ritualPillText}>Il rituale · 2 di 3</Text>
          </View>
        ) : null}
        <QuestionHero
          text={t.question.testo}
          footer="360 domande, una al giorno · Oggi tocca a voi due."
        />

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

        {state === 'revealed' && t.mine && t.partner.text !== undefined ? (
          <>
            <RevealedAnswers
              me={myName}
              mine={t.mine.text}
              partner={partner}
              theirs={t.partner.text}
              reactions={t.reactions}
              onReact={(kind) =>
                react.mutate(
                  { day: t.day, kind },
                  {
                    onError: (e) =>
                      toast.show(messageFor(e instanceof ApiError ? e.code : 'UNKNOWN')),
                  },
                )
              }
            />
            <View style={styles.afterRow}>
              <Pressable accessibilityRole="button" onPress={sendTiPenso} style={styles.afterBtn}>
                <Heart size={18} color={colors.bordeaux} />
                <Text style={styles.afterText}>Ti penso</Text>
              </Pressable>
            </View>
            {t.flame && t.flame.days > 0 ? (
              <View style={styles.flame}>
                <Flame size={20} color={colors.sage} />
                <Text
                  style={styles.flameText}
                >{`Fiamma mantenuta · ${t.flame.days} ${t.flame.days === 1 ? 'giorno' : 'giorni'}`}</Text>
              </View>
            ) : null}
            {ritual ? (
              <View style={styles.step3}>
                <Text style={styles.step3Label}>Il rituale · 3 di 3</Text>
                <Text style={styles.step3Title}>Un gioco dolce, per chiudere la serata</Text>
                <PrimaryButton
                  label="Giocate ora"
                  onPress={() => router.push('/(tabs)/giochi')}
                  style={{ marginTop: 14 }}
                />
              </View>
            ) : null}
          </>
        ) : null}
      </>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.cream }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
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
                  : `La tua risposta del ${shortItalianDate(lost.day)} non è partita in tempo: «${lost.text.slice(0, 80)}${lost.text.length > 80 ? '…' : ''}»`
              }
              action="Ho capito"
              onAction={dismissLost}
            />
          </View>
        ) : null}
        {body}
        {alone ? null : (
          <View style={{ alignItems: 'center', marginTop: 14 }}>
            <TextButton
              label="Le vostre risposte passate"
              icon={ClockCounterClockwise}
              onPress={() => router.push('/domanda/archivio')}
            />
          </View>
        )}
      </ScrollView>
      <ConfirmSeal
        open={confirm}
        busy={seal.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={doSeal}
      />
      {toast.node}
    </KeyboardAvoidingView>
  );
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
  afterRow: { marginTop: 12, flexDirection: 'row', gap: 10 },
  afterBtn: {
    flex: 1,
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
  flame: {
    marginTop: 12,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(126,143,110,.14)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  flameText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.ink },
  step3: { marginTop: 12, padding: 18, borderRadius: 20, backgroundColor: colors.bordeaux },
  step3Label: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.rose,
  },
  step3Title: {
    marginTop: 6,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 24,
    lineHeight: 28,
    color: colors.cream,
  },
});
