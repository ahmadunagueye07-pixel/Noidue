// Oggi — « qu'est-ce qu'on fait, nous deux, ce soir ? » en trois secondes : la
// question et le cœur de la semaine, avec un seul bouton ; puis le reste du jour.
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
import { SectionHead } from '../../components/header';
import { Heart, Needle, WifiSlash } from '../../components/icons';
import { useToast } from '../../components/inizio';
import {
  GentleActions,
  isPartnerLow,
  MoodSheet,
  SweetSheet,
  TodayCard,
} from '../../components/oggi';
import { JourneySheet } from '../../components/percorso';
import { FlameCount, RitualHero, useHomeSpacing } from '../../components/rituale';
import { Row, RowCard } from '../../components/rows';
import { OggiSkeleton } from '../../components/skeleton';
import { OfflineState } from '../../components/states';
import { WaitingPartner } from '../../components/waiting';
import { Notice } from '../../components/ui';
import { weekRange } from '../../lib/collezione';
import { heartLine } from '../../lib/cuori';
import { formatItalianDate, greeting } from '../../lib/dates';
import { connectionLead, messageFor } from '../../lib/errors.it';
import { invitation } from '../../lib/frase';
import { tick } from '../../lib/haptics';
import { buildRow, listenRow, playRow } from '../../lib/pilastri';
import { ritualView, type RitualAction, type RitualStep } from '../../lib/rituale';
import { greetingSize } from '../../lib/settimana';
import { useReadyHeart, useReveal, useSentenceRead, useWeekHeart } from '../../state/fili';
import { useFreshOnFocus, usePull, useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
import { useSendTiPenso } from '../../state/ti-penso';
import { useTonight } from '../../state/tonight';
import { colors } from '../../theme/colors';
import { type } from '../../theme/type';

export default function Oggi() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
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

  const together = couple?.status === 'COMPLETE';
  const hello = `${greeting(new Date().getHours())}${myName ? `, ${myName}` : ''}`;
  // What the page leaves to it: its margins, then the heart beside it.
  const room = Math.min(width, 640) - 2 * SIDE - (together ? 60 : 0);
  const header = (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        {/* Its line is kept while the day is on its way. */}
        <Text style={styles.date}>{t ? formatItalianDate(t.day) : ' '}</Text>
        <Text accessibilityRole="header" style={[styles.greeting, greetingSize(hello, room)]}>
          {hello}
        </Text>
        {t?.tiPenso ? <Text style={styles.heart}>{heartLine(partner, t.tiPenso)}</Text> : null}
      </View>
      {together ? <HeartButton onPress={tiPenso.send} /> : null}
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
          <RowCard accent style={{ marginTop: 14 }}>
            <Row
              icon={Needle}
              tint="gold"
              title={invite.title}
              line={invite.line}
              onPress={() => router.push('/frase')}
            />
          </RowCard>
        ) : ready.week ? (
          <RowCard accent style={{ marginTop: 14 }}>
            <Row
              icon={Heart}
              title="Il cuore della settimana è pronto"
              line={`${weekRange(ready.week)}, con il suo bollettino.`}
              onPress={() => openHeart(ready.week!)}
            />
          </RowCard>
        ) : null}
        <SectionHead title="Per voi, oggi">
          <FlameCount today={t} />
        </SectionHead>
        <TodayCard
          journey={t.journey}
          listen={listenRow(mood, partner)}
          play={playRow(giochi, partner)}
          build={buildRow(couple ?? undefined, t.day)}
          onJourney={() => {
            markJourney.reset();
            setPathOpen(true);
          }}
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

/** The margins of the page. */
const SIDE = 20;

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: SIDE, paddingBottom: 28 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  date: { ...type.small, color: colors.soft },
  greeting: { ...type.page, marginTop: 2, color: colors.bordeaux },
  heart: { ...type.smallStrong, marginTop: 2, color: colors.terracottaText },
});
