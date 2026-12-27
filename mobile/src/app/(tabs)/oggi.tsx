// Oggi — « qu'est-ce qu'on fait, nous deux, ce soir ? » en trois secondes : le
// cœur de la semaine et le rituel, avec un seul bouton ; puis les trois piliers.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import {
  giochiKey,
  todayKey,
  useGiochi,
  useMarkJourney,
  useSetMood,
  useToday,
} from '../../api/hooks';
import type { Mood } from '../../api/types';
import { HeartButton, HeartsDrift } from '../../components/cuori';
import { Heart, Needle, WifiSlash } from '../../components/icons';
import { useToast } from '../../components/inizio';
import {
  GentleActions,
  isPartnerLow,
  MoodSheet,
  PillarsCard,
  SweetSheet,
} from '../../components/oggi';
import { JourneyCard, JourneySheet } from '../../components/percorso';
import { RitualHero, useHomeSpacing } from '../../components/rituale';
import { Row, RowCard } from '../../components/rows';
import { OggiSkeleton } from '../../components/skeleton';
import { OfflineState } from '../../components/states';
import { WaitingPartner } from '../../components/waiting';
import { Monogram, Notice } from '../../components/ui';
import { weekRange } from '../../lib/collezione';
import { heartLine } from '../../lib/cuori';
import { formatItalianDate, greeting } from '../../lib/dates';
import { connectionLead, messageFor } from '../../lib/errors.it';
import { invitation } from '../../lib/frase';
import { tick } from '../../lib/haptics';
import { buildRow, listenRow, playRow } from '../../lib/pilastri';
import { ritualView, type RitualAction, type RitualStep } from '../../lib/rituale';
import { useReadyHeart, useReveal, useSentenceRead, useWeekHeart } from '../../state/fili';
import { useFreshOnFocus, usePull, useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
import { useSendTiPenso } from '../../state/ti-penso';
import { useTonight } from '../../state/tonight';
import { colors } from '../../theme/colors';

export default function Oggi() {
  const insets = useSafeAreaInsets();
  const small = useWindowDimensions().width < 350;
  const { top } = useHomeSpacing();
  const { me, queue } = useSession();
  const qc = useQueryClient();
  const today = useToday();
  const tonight = useTonight(today.data?.day);
  const heart = useWeekHeart();
  const ready = useReadyHeart();
  const sentence = useSentenceRead(today.data?.sentence?.week);
  const reveal = useReveal(today.data?.day);
  const giochi = useGiochi().data;
  const couple = useCouple().data;
  const setMood = useSetMood();
  const toast = useToast({ tabs: true });
  const [moodOpen, setMoodOpen] = useState(false);
  const [ritualStep, setRitualStep] = useState(false);
  const [sweetOpen, setSweetOpen] = useState(false);
  const [pathOpen, setPathOpen] = useState(false);
  const markJourney = useMarkJourney();

  const myName = couple?.me.firstName ?? me?.firstName ?? '';
  const partner = couple?.partner?.firstName ?? today.data?.partner.firstName ?? 'il tuo partner';
  const t = today.data;
  const invite =
    t && sentence.known
      ? invitation(t, couple?.partner?.firstName || t.partner.firstName || '', {
          read: sentence.read,
          queued: tonight.queued !== null,
        })
      : null;
  const shown = useShownError(today);
  useFreshOnFocus();
  const err = shown instanceof ApiError ? shown.code : shown ? 'UNKNOWN' : null;
  const offline = err === 'OFFLINE';

  const refresh = async () => {
    await queue.flush();
    await qc.invalidateQueries({ queryKey: todayKey });
    await qc.invalidateQueries({ queryKey: ['couple'] });
    await qc.invalidateQueries({ queryKey: giochiKey });
  };

  const pull = usePull(refresh);

  const tiPenso = useSendTiPenso(partner, toast.show);

  const toQuestion = () => router.push('/(tabs)/domanda');
  const openHeart = (week: string) => router.push({ pathname: '/cuori/[week]', params: { week } });
  const toGames = () => router.push('/(tabs)/giochi');
  const chooseMood = (thenQuestion: boolean) => {
    setRitualStep(thenQuestion);
    setMoodOpen(true);
  };

  const pickMood = (m: Mood) => {
    tick();
    setMood.mutate(m);
    setMoodOpen(false);
    if (ritualStep) {
      setRitualStep(false);
      toQuestion();
    }
  };

  const act = (action: RitualAction) => {
    if (action === 'MOOD' || action === 'START') chooseMood(action === 'START');
    else if (action === 'TI_PENSO') tiPenso.send();
    else if (action === 'GAME') toGames();
    else {
      if (action === 'REVEAL') reveal();
      toQuestion();
    }
  };

  const openStep = (step: RitualStep) => {
    if (step === 'meteo') chooseMood(false);
    else if (step === 'domanda') toQuestion();
    else toGames();
  };

  const hour = new Date().getHours();
  const header = (
    <View style={styles.header}>
      <Monogram width={46} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.greeting, small && styles.greetingSmall]} numberOfLines={3}>
          {`${greeting(hour)}${myName ? `, ${myName}` : ''}`}
        </Text>
        {t ? <Text style={styles.date}>{formatItalianDate(t.day)}</Text> : null}
        {t?.tiPenso ? <Text style={styles.heart}>{heartLine(partner, t.tiPenso)}</Text> : null}
      </View>
      {couple?.status === 'COMPLETE' ? <HeartButton onPress={tiPenso.send} /> : null}
    </View>
  );

  let body: React.ReactNode;
  if (err === 'COUPLE_INCOMPLETE' || couple?.status === 'WAITING') {
    body = <WaitingPartner />;
  } else if (!t) {
    body =
      err && !offline ? (
        <View style={{ marginTop: 20 }}>
          <Notice text={messageFor(err)} action="Riprova" onAction={refresh} />
        </View>
      ) : offline ? (
        <OfflineState onRetry={refresh} />
      ) : (
        <OggiSkeleton />
      );
  } else if (heart) {
    const { mood, flame } = t;
    body = (
      <>
        <RitualHero
          view={ritualView(t, partner, {
            queued: tonight.queued !== null,
            opened: tonight.opened,
            played: !!giochi?.playedToday.length,
            tomorrow: couple?.ritualTime,
          })}
          heart={heart}
          me={myName}
          partner={partner}
          here={{
            me: !!(flame?.mePresent || mood?.mine || t.mine),
            partner: !!(flame?.partnerPresent || mood?.partner || t.partner.hasAnswered),
          }}
          mood={mood?.mine ?? null}
          busy={tiPenso.busy}
          onHeart={() => openHeart(t.week[0]!.day)}
          onAction={act}
          onStep={openStep}
        />
        {isPartnerLow(mood) ? (
          <GentleActions
            partner={partner}
            onTiPenso={tiPenso.send}
            onGame={toGames}
            onSweet={() => setSweetOpen(true)}
          />
        ) : null}
        {/* One thing at a time: the sentence of these evenings, then the finished heart. */}
        {invite ? (
          <RowCard style={{ marginTop: 14 }}>
            <Row
              icon={Needle}
              tint="gold"
              title={invite.title}
              line={invite.line}
              onPress={() => router.push('/frase')}
            />
          </RowCard>
        ) : ready.week ? (
          <RowCard style={{ marginTop: 14 }}>
            <Row
              icon={Heart}
              title="Il cuore della settimana è pronto"
              line={`${weekRange(ready.week)}, con il suo bollettino.`}
              onPress={() => openHeart(ready.week!)}
            />
          </RowCard>
        ) : null}
        <JourneyCard
          today={t}
          onOpen={() => {
            markJourney.reset();
            setPathOpen(true);
          }}
        />
        <PillarsCard
          listen={listenRow(mood, partner)}
          play={playRow(giochi, partner)}
          build={buildRow(couple ?? undefined, t.day)}
          onListen={() => chooseMood(false)}
          onPlay={toGames}
          onBuild={() => router.push('/(tabs)/noi')}
        />
      </>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <HeartsDrift />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + top }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={colors.terracotta}
          />
        }
      >
        {offline && t ? (
          <View style={{ marginBottom: 14 }}>
            <Notice
              icon={WifiSlash}
              text={`${connectionLead(shown)} · Il meteo e la fiamma si aggiornano appena torna la rete.`}
              action="Riprova"
              onAction={refresh}
            />
          </View>
        ) : null}
        {header}
        {body}
      </ScrollView>
      <MoodSheet
        open={moodOpen}
        onClose={() => {
          setMoodOpen(false);
          setRitualStep(false);
        }}
        mood={t?.mood ?? null}
        partner={partner}
        ritualStep={ritualStep}
        onPick={pickMood}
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
      {t ? (
        <JourneySheet
          open={pathOpen}
          onClose={() => setPathOpen(false)}
          journey={t.journey}
          busy={markJourney.isPending}
          error={
            markJourney.error
              ? messageFor(
                  markJourney.error instanceof ApiError ? markJourney.error.code : 'UNKNOWN',
                )
              : null
          }
          onMark={(phrase) =>
            markJourney.mutate(phrase ? { phrase } : {}, {
              onSuccess: () => toast.show('Tappa segnata, per voi due.'),
            })
          }
        />
      ) : null}
      {toast.node}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 28 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  greeting: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    lineHeight: 31,
    color: colors.bordeaux,
  },
  // A long first name keeps to one line, whole, on the narrowest phones.
  greetingSmall: { fontSize: 23, lineHeight: 26 },
  date: {
    marginTop: 3,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.soft,
  },
  heart: {
    marginTop: 4,
    fontFamily: 'Nunito_700Bold',
    fontSize: 13,
    color: colors.terracottaText,
  },
});
