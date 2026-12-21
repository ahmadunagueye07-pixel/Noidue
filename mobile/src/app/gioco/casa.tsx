// Casa dei sogni — une partie à deux, en plein écran (maquette 06 « Partita ») :
// consignes, trois pièces, un choix scellé chacun, puis les deux ensemble.
// Comme Domanda : mon choix reste caché tant que l'autre n'a pas choisi.
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { useCasa, usePickCasa, useStartCasa } from '../../api/hooks';
import { Dot } from '../../components/domanda';
import { ChatCircle, CheckCircle, HouseLine, LockSimple, X } from '../../components/icons';
import { useReducedMotion } from '../../components/motion';
import { IconBubble, Notice, PrimaryButton } from '../../components/ui';
import { messageFor } from '../../lib/errors.it';
import { casaEnd, casaPhase, casaSeenOnOpen } from '../../lib/giochi';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : e ? 'UNKNOWN' : null);

export default function CasaDeiSogni() {
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const couple = useCouple().data;
  const myName = couple?.me.firstName ?? me?.firstName ?? '';
  const partner = couple?.partner?.firstName ?? 'Il tuo partner';
  const [started, setStarted] = useState(false);
  const [seen, setSeen] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(false);
  const casaQ = useCasa(waiting);
  const start = useStartCasa();
  const pick = usePickCasa();
  const casa = casaQ.data;

  // A game left half-way (or started by the partner) is taken up again, on
  // the room where it stopped. Joining it goes through the server like
  // « Iniziamo »: it counts as played today and as being here tonight.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || started || !casa || casa.finished) return;
    resumed.current = true;
    setSeen(casaSeenOnOpen(casa));
    setStarted(true);
    start.mutate(undefined, { onSuccess: (c) => setSeen((s) => s ?? casaSeenOnOpen(c)) });
  }, [casa, started, start]);

  const intro = !started && (casaQ.isSuccess ? !casa || casa.finished : false);
  const phase = casa && !intro && seen !== null ? casaPhase(casa, seen) : null;
  const isWaiting = phase?.kind === 'wait';
  useEffect(() => setWaiting(isWaiting), [isWaiting]);

  const reveal = useRef(new Animated.Value(0)).current;
  const reduceMotion = useReducedMotion();
  const revealKey = phase?.kind === 'reveal' ? phase.round : -1;
  useEffect(() => {
    reveal.setValue(0);
    if (revealKey >= 0)
      Animated.timing(reveal, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, [revealKey, reveal]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/giochi'));
  const err = codeOf(start.error) ?? codeOf(pick.error) ?? codeOf(casaQ.error);

  const label =
    !phase || phase.kind === 'end' ? 'Casa dei sogni' : `Stanza ${phase.round + 1} di 3`;
  const progress = !phase
    ? 0
    : phase.kind === 'end'
      ? 1
      : (phase.round + (phase.kind === 'reveal' ? 1 : 0.5)) / 3;

  let content: React.ReactNode;
  if (!casaQ.isSuccess && !casaQ.error) {
    content = <ActivityIndicator color={colors.terracotta} style={{ marginTop: 60 }} />;
  } else if (intro || !casa || !phase) {
    content = (
      <View>
        {/* The same house as on the game's card in Giochi. */}
        <View style={{ marginTop: 8 }}>
          <IconBubble icon={HouseLine} size={56} bg="rgba(233,195,192,.4)" />
        </View>
        <Text style={[styles.h1, { marginTop: 18 }]}>Casa dei sogni</Text>
        <Text style={styles.lead}>
          Tre stanze, una scelta a testa. Ognuno sceglie in segreto: poi scoprite dove vi
          incontrate.
        </Text>
        <Text style={styles.meta}>2 giocatori · 10 min</Text>
        <PrimaryButton
          label="Iniziamo"
          busy={start.isPending}
          onPress={() =>
            start.mutate(undefined, {
              onSuccess: (c) => {
                setSeen(casaSeenOnOpen(c));
                setStarted(true);
              },
            })
          }
          style={{ marginTop: 28 }}
        />
      </View>
    );
  } else if (phase.kind === 'end') {
    const end = casaEnd(casa);
    content = (
      <View>
        <Text style={styles.h1}>La vostra casa dei sogni</Text>
        <Text style={styles.endMet}>{end.met}</Text>
        {end.talk ? <Text style={styles.endTalk}>{end.talk}</Text> : null}
        {casa.rounds.map((r, i) => {
          const p = casa.picks[i]!;
          return (
            <View key={r.title} style={styles.endRow}>
              <Text style={styles.endRoom}>{r.title}</Text>
              <Text style={styles.endPick}>{`${myName}: ${r.opts[p.mine ?? 0]}`}</Text>
              <Text style={styles.endPick}>{`${partner}: ${r.opts[p.partner ?? 0]}`}</Text>
            </View>
          );
        })}
        <PrimaryButton label="Fatto" onPress={close} style={{ marginTop: 24 }} />
      </View>
    );
  } else {
    const r = casa.rounds[phase.round]!;
    const p = casa.picks[phase.round]!;
    content = (
      <View>
        <Text style={styles.roomLabel}>{r.title}</Text>
        <Text style={styles.q}>{r.q}</Text>
        {phase.kind === 'pick' ? (
          <>
            {r.opts.map((o, i) => (
              <Pressable
                key={o}
                accessibilityRole="button"
                accessibilityLabel={o}
                disabled={pick.isPending}
                onPress={() => pick.mutate({ sessionId: casa.id, round: phase.round, choice: i })}
                style={({ pressed }) => [styles.opt, pressed && styles.optPressed]}
              >
                <View style={styles.letter}>
                  <Text style={styles.letterText}>{'ABC'[i]}</Text>
                </View>
                <Text style={styles.optText}>{o}</Text>
              </Pressable>
            ))}
            <Text style={styles.hint}>
              {`${partner} non vede la tua scelta finché non ha scelto anche la sua.`}
            </Text>
          </>
        ) : null}
        {phase.kind === 'wait' ? (
          <>
            <View style={styles.answer}>
              <View style={styles.answerHead}>
                <Dot letter={myName} me />
                <Text style={styles.answerName}>{myName}</Text>
              </View>
              <Text style={styles.answerText}>{r.opts[p.mine ?? 0]}</Text>
            </View>
            <View style={styles.sealed}>
              <LockSimple size={18} color={colors.gold} />
              <Text style={styles.sealedText}>Scelta sigillata</Text>
            </View>
            <View style={styles.waitRow}>
              <ActivityIndicator color={colors.terracotta} />
              <Text style={styles.waitText}>{`${partner} sta scegliendo la sua…`}</Text>
            </View>
          </>
        ) : null}
        {phase.kind === 'reveal' ? (
          <Animated.View
            style={{
              opacity: reveal,
              transform: reduceMotion
                ? []
                : [
                    {
                      translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }),
                    },
                  ],
            }}
          >
            <View style={styles.answer}>
              <View style={styles.answerHead}>
                <Dot letter={myName} me />
                <Text style={styles.answerName}>{myName}</Text>
              </View>
              <Text style={styles.answerText}>{r.opts[p.mine ?? 0]}</Text>
            </View>
            <View style={styles.answer}>
              <View style={styles.answerHead}>
                <Dot letter={partner} me={false} />
                <Text style={styles.answerName}>{partner}</Text>
              </View>
              <Text style={styles.answerText}>{r.opts[p.partner ?? 0]}</Text>
            </View>
            <View
              style={[
                styles.match,
                {
                  backgroundColor: phase.same ? 'rgba(126,143,110,.14)' : 'rgba(233,195,192,.35)',
                },
              ]}
            >
              {phase.same ? (
                <CheckCircle size={20} color={colors.sage} />
              ) : (
                <ChatCircle size={20} color={colors.bordeaux} />
              )}
              <Text style={styles.matchText}>
                {phase.same
                  ? 'Stessa scelta: qui vi siete già incontrati.'
                  : 'Scelte diverse: un bel tema per stasera.'}
              </Text>
            </View>
          </Animated.View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream, paddingTop: insets.top + 8 }}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chiudi"
          onPress={close}
          style={styles.close}
        >
          <X size={22} color={colors.soft} />
        </Pressable>
        <Text style={styles.topLabel}>{label}</Text>
        <View style={{ width: 48 }} />
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
      </View>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {err ? (
          <View style={{ marginBottom: 14 }}>
            <Notice text={messageFor(err)} action="Riprova" onAction={() => void casaQ.refetch()} />
          </View>
        ) : null}
        {content}
      </ScrollView>
      {phase?.kind === 'reveal' ? (
        <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 20 }}>
          <PrimaryButton
            label={phase.round < 2 ? 'Prossima stanza' : 'Vedi la vostra casa'}
            onPress={() => setSeen(phase.round + 1)}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  topLabel: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.soft,
  },
  track: {
    marginTop: 6,
    marginHorizontal: 20,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(201,168,106,.3)',
  },
  fill: { height: 3, borderRadius: 2, backgroundColor: colors.gold },
  scroll: { padding: 20, paddingBottom: 32 },
  h1: {
    marginTop: 12,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 36,
    lineHeight: 40,
    color: colors.bordeaux,
  },
  lead: {
    marginTop: 10,
    fontFamily: 'Nunito_400Regular',
    fontSize: 17,
    lineHeight: 25,
    color: colors.ink,
  },
  meta: { marginTop: 10, fontFamily: 'Nunito_700Bold', fontSize: 14, color: colors.soft },
  roomLabel: {
    marginTop: 8,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 12,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.bordeaux,
  },
  q: {
    marginTop: 6,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 30,
    lineHeight: 34,
    color: colors.bordeaux,
  },
  opt: {
    marginTop: 12,
    minHeight: 64,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.5)',
    backgroundColor: colors.white,
  },
  optPressed: { backgroundColor: 'rgba(196,102,59,.08)' },
  letter: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(110,36,52,.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.bordeaux },
  optText: {
    flex: 1,
    fontFamily: 'Nunito_700Bold',
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  hint: {
    marginTop: 16,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.soft,
  },
  answer: {
    marginTop: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
  },
  answerHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  answerName: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.ink },
  answerText: {
    marginTop: 10,
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 22,
    lineHeight: 28,
    color: colors.ink,
  },
  sealed: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  sealedText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.bordeaux },
  waitRow: { marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 10 },
  waitText: { fontFamily: 'Nunito_400Regular', fontSize: 15, color: colors.soft },
  match: {
    marginTop: 14,
    padding: 14,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  matchText: { flex: 1, fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.ink },
  endMet: {
    marginTop: 14,
    fontFamily: 'Nunito_700Bold',
    fontSize: 17,
    lineHeight: 25,
    color: colors.ink,
  },
  endTalk: {
    marginTop: 6,
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    lineHeight: 23,
    color: colors.soft,
  },
  endRow: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(201,168,106,.3)',
  },
  endRoom: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.bordeaux },
  endPick: {
    marginTop: 4,
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
});
