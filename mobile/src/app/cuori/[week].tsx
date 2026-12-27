// Il cuore della settimana — un cœur en grand. On touche un fil, et la soirée
// revient ; une fois fini, il raconte sa semaine et rejoint les autres.
import { Redirect, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { useHeart, useShareHeart, useShareSentence } from '../../api/heart-hooks';
import { useToday } from '../../api/hooks';
import {
  BulletinCard,
  EveningCard,
  EveningOnItsWay,
  TouchHeart,
  WeekDays,
} from '../../components/cuori-settimana';
import { beatHeart } from '../../components/filo';
import { SentenceCard } from '../../components/frase';
import { CaretLeft, Heart, ShareNetwork } from '../../components/icons';
import { useToast } from '../../components/inizio';
import { Row, RowCard } from '../../components/rows';
import { Bone, Pulse } from '../../components/skeleton';
import { OfflineState } from '../../components/states';
import { Notice, OutlineButton, PrimaryButton } from '../../components/ui';
import { dayButtons, eveningView, isLatest, sameHeart, weekRange } from '../../lib/collezione';
import { formatItalianDate, isCalendarDate } from '../../lib/dates';
import { messageFor } from '../../lib/errors.it';
import { heartFinished, isThrough, weaveOf, type Weave } from '../../lib/filo';
import { weekCard } from '../../lib/frase';
import { tick } from '../../lib/haptics';
import { firstDay, isWoven, mySide, thisWeek } from '../../lib/settimana';
import { useReadyHeart, useSentenceRead, useWeekHeart } from '../../state/fili';
import { useFreshOnFocus, useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
import { useTonight } from '../../state/tonight';
import { colors } from '../../theme/colors';

const BARE: Weave = { left: [], right: [], hem: false };
/** Before a heart seen for the first time weaves itself, or a finished one beats. */
const GREET_MS = 600;

export default function CuoreDellaSettimana() {
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const looking = useIsFocused();
  const { week } = useLocalSearchParams<{ week: string }>();
  const { me } = useSession();
  const couple = useCouple().data;
  const t = useToday().data;
  const { queued } = useTonight(t?.day);
  // The week under way is followed as on Oggi; a past one comes from the server,
  // and meanwhile this week's threads keep waiting to be seen passing.
  const now = !!t && t.week[0]?.day === week;
  const live = useWeekHeart(now ? undefined : null);
  const detail = useHeart(week);
  const ready = useReadyHeart();
  const share = useShareHeart(week);
  const shareSentence = useShareSentence(week);
  const sentenceRead = useSentenceRead(week);
  const toast = useToast();
  const shown = useShownError(detail);
  useFreshOnFocus();
  const [day, setDay] = useState<string | null>(null);

  const role = couple?.me.role ?? 'CREATOR';
  const mine = mySide(role);
  const my = couple?.me.firstName || me?.firstName || 'Tu';
  const partner = couple?.partner?.firstName || t?.partner.firstName || '';
  const theirs = partner || 'Il tuo partner';
  const names = mine === 'left' ? { left: my, right: theirs } : { left: theirs, right: my };

  const d = detail.data;
  const heart = now ? thisWeek(t, role, queued !== null) : d;
  const days = heart?.days;
  const today = t?.day ?? d?.today;
  const first = now ? firstDay(t) : d?.first;
  const past = useMemo(() => d && weaveOf(d.days, d.today, d.first, d.hem), [d]);
  const weave = now ? live?.weave : past;
  const finished = !!days && !!today && heartFinished(days, today);
  // This week's is discovered on its own page; a past one is simply kept here.
  const sentence = now ? (sentenceRead.known ? t.sentence : null) : (d?.sentence ?? null);

  // What the server tells of a week changes at midnight, with each answer, and once its
  // heart is finished. It is never left behind: past Sunday, the page goes on from it.
  const { refetch } = detail;
  const behind =
    !!d &&
    !!t &&
    (d.today !== t.day || (finished && !d.bulletin) || (now && !!heart && !sameHeart(heart, d)));
  useEffect(() => {
    if (behind) void refetch();
  }, [behind, t, refetch]);

  // Seen for the first time, the whole week weaves itself; later, the heart is there.
  const { known, seen } = ready;
  const [visit, setVisit] = useState<'first' | 'again' | null>(null);
  if (!visit && known) setVisit(ready.week === week ? 'first' : 'again');
  const [unveiled, setUnveiled] = useState(false);
  useEffect(() => {
    if (visit !== 'first') return;
    const id = setTimeout(() => setUnveiled(true), GREET_MS);
    return () => clearTimeout(id);
  }, [visit]);
  useEffect(() => {
    if (visit && looking && finished) seen(week);
  }, [visit, looking, finished, seen, week]);
  // It beats for whoever comes back; one that finishes now beats on its own.
  const greeted = useRef(false);
  useEffect(() => {
    if (!weave || !visit || greeted.current) return;
    greeted.current = true;
    if (visit === 'again' && isWoven(weave)) setTimeout(beatHeart, GREET_MS);
  }, [weave, visit]);

  const err = shown ? (shown instanceof ApiError ? shown.code : 'UNKNOWN') : null;
  if (!isCalendarDate(week) || (!now && !d && (err === 'NOT_FOUND' || err === 'INVALID_DAY')))
    return <Redirect href="/cuori" />;

  const select = (next: string | null) => {
    if (next === day && !next) return;
    tick();
    setDay(next === day ? null : next);
  };
  const at = days ? days.findIndex((x) => x.day === day) : -1;
  const chosen = days?.[at];
  const width = Math.round(
    Math.min((Math.min(screen.width, 640) - 40) * 0.86, screen.height * 0.4, 330),
  );
  const begun = !!weave && [...weave.left, ...weave.right].some(isThrough);
  const notShared = {
    onError: (e: unknown) => toast.show(messageFor(e instanceof ApiError ? e.code : 'UNKNOWN')),
  };

  let body: React.ReactNode;
  if (!now && !d && err) {
    body =
      err === 'OFFLINE' ? (
        <OfflineState onRetry={refetch} />
      ) : (
        <View style={{ marginTop: 20 }}>
          <Notice text={messageFor(err)} action="Riprova" onAction={() => void refetch()} />
        </View>
      );
  } else {
    const drawn = visit === 'again' || unveiled ? weave : undefined;
    body = (
      <>
        <View style={{ marginTop: 14 }}>
          <TouchHeart
            // A heart already seen is simply there when it arrives.
            key={visit === 'first' || drawn ? 'cuore' : 'telaio'}
            weave={drawn ?? BARE}
            width={width}
            lit={chosen ? at : null}
            onTouch={(i) => select((i !== null && days?.[i]?.day) || null)}
          />
        </View>
        {days && today && first ? (
          <>
            <WeekDays
              days={dayButtons(days, today, first, names)}
              selected={day}
              onSelect={select}
            />
            {chosen ? (
              chosen.day >= today || (d && chosen.day < d.today) ? (
                <EveningCard
                  view={eveningView(
                    chosen,
                    d?.evenings.find((e) => e.day === chosen.day),
                    { today, names, mine },
                  )}
                  onDomanda={() => router.navigate('/(tabs)/domanda')}
                />
              ) : (
                <EveningOnItsWay
                  title={formatItalianDate(chosen.day)}
                  problem={err}
                  onRetry={() => void refetch()}
                />
              )
            ) : (
              <Text style={styles.hint}>
                {begun
                  ? 'Tocca un filo: ritrovi quella sera.'
                  : 'Un cuore nuovo, tutto da tessere.'}
              </Text>
            )}
            {sentence ? (
              <SentenceCard
                card={weekCard(sentence, partner, !now || sentenceRead.read)}
                sharing={shareSentence.isPending}
                onOpen={() => router.push('/frase')}
                onShare={() => shareSentence.mutate(undefined, notShared)}
              />
            ) : null}
            {finished && d?.bulletin ? (
              <BulletinCard bulletin={d.bulletin} week={week} today={today} />
            ) : null}
            {finished ? (
              !d?.bulletin && !err ? (
                // The button waits for the card above it: it never moves under the finger.
                <Pulse style={{ marginTop: 14 }}>
                  <Bone h={190} />
                </Pulse>
              ) : (
                <View style={{ marginTop: 18, gap: 12 }}>
                  {isLatest(week, today) ? (
                    <PrimaryButton
                      label="Tenetelo"
                      onPress={() => {
                        tick();
                        router.dismissTo({ pathname: '/cuori', params: { nuovo: week } });
                      }}
                    />
                  ) : null}
                  <OutlineButton
                    label="Condividi l'immagine"
                    icon={ShareNetwork}
                    busy={share.isPending}
                    onPress={() => share.mutate(undefined, notShared)}
                  />
                </View>
              )
            ) : (
              <RowCard style={{ marginTop: 18 }}>
                <Row
                  icon={Heart}
                  title="I vostri cuori"
                  line="Uno per settimana, da ritrovare qui."
                  onPress={() => router.dismissTo('/cuori')}
                />
              </RowCard>
            )}
          </>
        ) : null}
      </>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 28,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Indietro"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/oggi'))}
          style={styles.back}
        >
          <CaretLeft size={22} color={colors.bordeaux} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>
          Il cuore della settimana
        </Text>
        <Text style={styles.range}>{weekRange(week)}</Text>
        {body}
      </ScrollView>
      {toast.node}
    </View>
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
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 30,
    lineHeight: 33,
    color: colors.bordeaux,
  },
  range: {
    marginTop: 4,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    color: colors.soft,
  },
  hint: {
    marginTop: 12,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    color: colors.soft,
  },
});
