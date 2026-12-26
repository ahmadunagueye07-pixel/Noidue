// Oggi — « qu'est-ce qu'on fait, nous deux, ce soir ? » en trois secondes : le
// rituel d'abord, avec un seul bouton ; puis la semaine ; puis les trois piliers.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import {
  giochiKey,
  todayKey,
  useGiochi,
  useMarkJourney,
  useSetMood,
  useTiPenso,
  useToday,
} from '../../api/hooks';
import type { Mood } from '../../api/types';
import { Heart, WifiSlash } from '../../components/icons';
import { useToast } from '../../components/inizio';
import {
  GentleActions,
  isPartnerLow,
  MoodSheet,
  PillarsCard,
  SweetSheet,
} from '../../components/oggi';
import { JourneyRow, JourneySheet } from '../../components/percorso';
import { EveningsStrip, RitualHero } from '../../components/rituale';
import { RowCard } from '../../components/rows';
import { OggiSkeleton } from '../../components/skeleton';
import { OfflineState } from '../../components/states';
import { WaitingPartner } from '../../components/waiting';
import { Monogram, Notice } from '../../components/ui';
import { formatItalianDate, greeting } from '../../lib/dates';
import { connectionLead, messageFor } from '../../lib/errors.it';
import { buzz, tick } from '../../lib/haptics';
import { buildRow, listenRow, playRow } from '../../lib/pilastri';
import { ritualView, type RitualAction, type RitualStep } from '../../lib/rituale';
import { usePull, useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
import { useTonight } from '../../state/tonight';
import { colors } from '../../theme/colors';

export default function Oggi() {
  const insets = useSafeAreaInsets();
  const { me, queue } = useSession();
  const qc = useQueryClient();
  const today = useToday();
  const tonight = useTonight(today.data?.day);
  const giochi = useGiochi().data;
  const couple = useCouple().data;
  const setMood = useSetMood();
  const tiPenso = useTiPenso();
  const toast = useToast({ tabs: true });
  const [moodOpen, setMoodOpen] = useState(false);
  const [ritualStep, setRitualStep] = useState(false);
  const [sweetOpen, setSweetOpen] = useState(false);
  const [pathOpen, setPathOpen] = useState(false);
  const markJourney = useMarkJourney();

  const myName = couple?.me.firstName ?? me?.firstName ?? '';
  const partner = couple?.partner?.firstName ?? today.data?.partner.firstName ?? 'il tuo partner';
  const t = today.data;
  const shown = useShownError(today);
  const err = shown instanceof ApiError ? shown.code : shown ? 'UNKNOWN' : null;
  const offline = err === 'OFFLINE';

  const refresh = async () => {
    await queue.flush();
    await qc.invalidateQueries({ queryKey: todayKey });
    await qc.invalidateQueries({ queryKey: ['couple'] });
    await qc.invalidateQueries({ queryKey: giochiKey });
  };

  const pull = usePull(refresh);

  const sendTiPenso = () =>
    tiPenso.mutate(undefined, {
      onSuccess: () => {
        buzz();
        toast.show(`«Ti penso» inviato a ${partner}`);
      },
      onError: (e) => toast.show(messageFor(e instanceof ApiError ? e.code : 'UNKNOWN')),
    });

  const toQuestion = () => router.push('/(tabs)/domanda');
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
    else if (action === 'TI_PENSO') sendTiPenso();
    else if (action === 'GAME') toGames();
    else {
      if (action === 'REVEAL') {
        buzz();
        tonight.open();
      }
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
        <Text style={styles.greeting} numberOfLines={2}>
          {`${greeting(hour)}${myName ? `, ${myName}` : ''}`}
        </Text>
        {t ? <Text style={styles.date}>{formatItalianDate(t.day)}</Text> : null}
      </View>
      {couple?.status === 'COMPLETE' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ti penso"
          onPress={sendTiPenso}
          style={styles.heart}
        >
          <Heart size={22} color={colors.bordeaux} />
        </Pressable>
      ) : null}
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
  } else if (tonight.ready) {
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
          me={myName}
          partner={partner}
          here={{
            me: !!(flame?.mePresent || mood?.mine || t.mine),
            partner: !!(flame?.partnerPresent || mood?.partner || t.partner.hasAnswered),
          }}
          mood={mood?.mine ?? null}
          busy={tiPenso.isPending}
          onAction={act}
          onStep={openStep}
        />
        {isPartnerLow(mood) ? (
          <GentleActions
            partner={partner}
            onTiPenso={sendTiPenso}
            onGame={toGames}
            onSweet={() => setSweetOpen(true)}
          />
        ) : null}
        <RowCard style={{ marginTop: 14 }}>
          <EveningsStrip today={t} onOpen={() => router.push('/domanda/archivio')} />
          <JourneyRow
            journey={t.journey}
            onOpen={() => {
              markJourney.reset();
              setPathOpen(true);
            }}
          />
        </RowCard>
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
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 16 }]}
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
              onSuccess: () => toast.show('Tappa segnata, per tutti e due.'),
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
  date: {
    marginTop: 3,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.soft,
  },
  heart: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.5)',
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
});
