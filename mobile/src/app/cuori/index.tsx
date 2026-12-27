// I vostri cuori — un cœur par semaine, mois par mois. En toucher un ouvre sa
// semaine, où chaque fil ramène une soirée.
import { router, useLocalSearchParams } from 'expo-router';
import { memo, useEffect, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { useHearts } from '../../api/heart-hooks';
import { useToday } from '../../api/hooks';
import type { HeartDTO } from '../../api/types';
import { MiniCuore } from '../../components/filo';
import { CaretLeft, ImageSquare } from '../../components/icons';
import { useReducedMotion } from '../../components/motion';
import { Row, RowCard } from '../../components/rows';
import { CuoriSkeleton } from '../../components/skeleton';
import { OfflineState } from '../../components/states';
import { Notice } from '../../components/ui';
import {
  collectionLine,
  hasPoster,
  hemShown,
  monthsOf,
  weekRange,
  withThisWeek,
} from '../../lib/collezione';
import { messageFor } from '../../lib/errors.it';
import { heartFinished, weaveOf } from '../../lib/filo';
import { thisWeek } from '../../lib/settimana';
import { useSentenceRead } from '../../state/fili';
import { useFreshOnFocus, useShownError } from '../../state/live';
import { useCouple } from '../../state/session';
import { useTonight } from '../../state/tonight';
import { colors } from '../../theme/colors';

const GAP = 8;

export default function Cuori() {
  const insets = useSafeAreaInsets();
  // On a tablet, the page keeps a phone's width (_layout.tsx) and six hearts a row.
  const room = Math.min(useWindowDimensions().width, 640) - 40;
  const columns = room > 480 ? 6 : 4;
  const width = Math.floor((room - GAP * (columns - 1)) / columns);
  const { nuovo } = useLocalSearchParams<{ nuovo?: string }>();
  const hearts = useHearts();
  const shown = useShownError(hearts);
  const err = shown ? (shown instanceof ApiError ? shown.code : 'UNKNOWN') : null;
  const head = hearts.data?.pages[0];
  const sentence = useSentenceRead(head?.items[0]?.week);
  useFreshOnFocus();

  // This page stays under the heart that has just been finished: this week's follows the
  // evening as Oggi does, and lands here as it was left.
  const t = useToday().data;
  const { queued } = useTonight(t?.day);
  const role = useCouple().data?.me.role;
  const items = useMemo(
    () =>
      withThisWeek(
        hearts.data?.pages.flatMap((p) => p.items) ?? [],
        t && role ? thisWeek(t, role, queued !== null) : null,
      ),
    [hearts.data, t, role, queued],
  );
  const months = useMemo(() => (head ? monthsOf(items, head.today) : []), [items, head]);
  const { refetch: again } = hearts;
  // At midnight another week may begin.
  const over = !!head && !!t && head.today !== t.day;
  useEffect(() => {
    if (over) void again();
  }, [over, again]);

  const header = (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Indietro"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/oggi'))}
        style={styles.back}
      >
        <CaretLeft size={22} color={colors.bordeaux} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>
        I vostri cuori
      </Text>
      {head ? <Text style={styles.sub}>{collectionLine(head)}</Text> : null}
      {head && hasPoster({ today: head.today, items }) ? (
        <RowCard style={{ marginTop: 16 }}>
          <Row
            icon={ImageSquare}
            title="Il vostro poster"
            line="Tutti i vostri cuori su un foglio, da stampare o condividere."
            onPress={() => router.push('/cuori/poster')}
          />
        </RowCard>
      ) : null}
      {err && (head || err !== 'OFFLINE') ? (
        <View style={{ marginTop: 14 }}>
          <Notice text={messageFor(err)} action="Riprova" onAction={() => void again()} />
        </View>
      ) : null}
    </View>
  );

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.cream }}
      contentContainerStyle={{
        paddingTop: insets.top + 8,
        paddingHorizontal: 20,
        paddingBottom: insets.bottom + 28,
      }}
      showsVerticalScrollIndicator={false}
      data={months}
      keyExtractor={(m) => m.label}
      ListHeaderComponent={header}
      ListEmptyComponent={
        !err ? (
          <CuoriSkeleton width={width} />
        ) : err === 'OFFLINE' ? (
          <OfflineState onRetry={again} />
        ) : undefined
      }
      onEndReached={() =>
        hearts.hasNextPage && !hearts.isFetchingNextPage && void hearts.fetchNextPage()
      }
      ListFooterComponent={
        hearts.isFetchingNextPage ? (
          <ActivityIndicator color={colors.terracotta} style={{ marginTop: 16 }} />
        ) : undefined
      }
      renderItem={({ item: month }) => (
        <View style={styles.month}>
          <Text accessibilityRole="header" style={styles.label}>
            {month.label}
          </Text>
          <View style={styles.hearts}>
            {month.hearts.map((h) => (
              <Tile
                key={h.week}
                heart={h}
                hem={hemShown(h, head!.today, sentence.read)}
                today={head!.today}
                first={head!.first}
                width={width}
                arriving={h.week === nuovo}
              />
            ))}
          </View>
        </View>
      )}
    />
  );
}

const Tile = memo(function Tile({
  heart,
  hem,
  today,
  first,
  width,
  arriving,
}: {
  heart: HeartDTO;
  hem: boolean;
  today: string;
  first: string;
  width: number;
  /** Just kept: it comes to its place. */
  arriving: boolean;
}) {
  const weave = useMemo(() => weaveOf(heart.days, today, first, hem), [heart, today, first, hem]);
  const still = useReducedMotion();
  const come = useRef(new Animated.Value(arriving ? 0 : 1)).current;
  useEffect(() => {
    if (!arriving) return;
    come.setValue(0);
    Animated.timing(come, {
      toValue: 1,
      delay: 250,
      duration: still ? 0 : 700,
      easing: Easing.out(Easing.back(1.6)),
      useNativeDriver: true,
    }).start();
  }, [arriving, come, still]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${weekRange(heart.week)}${heartFinished(heart.days, today) ? '' : ', si sta tessendo'}`}
      accessibilityHint="Apre il cuore di quella settimana"
      onPress={() => router.push({ pathname: '/cuori/[week]', params: { week: heart.week } })}
      style={({ pressed }) => pressed && { opacity: 0.75 }}
    >
      <Animated.View
        style={{
          opacity: come.interpolate({
            inputRange: [0, 0.4],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          }),
          transform: [{ scale: come.interpolate({ inputRange: [0, 1], outputRange: [1.7, 1] }) }],
        }}
      >
        <MiniCuore weave={weave} width={width} />
      </Animated.View>
    </Pressable>
  );
});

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
  sub: { marginTop: 6, fontFamily: 'Nunito_400Regular', fontSize: 14, color: colors.soft },
  month: { marginTop: 20 },
  label: { fontFamily: 'Nunito_700Bold', fontSize: 14, color: colors.soft },
  hearts: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 12 },
});
