// Le vostre risposte passate — le journal du couple, en lecture seule.
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { useArchive } from '../../api/hooks';
import { archiveHeader, pastEvening } from '../../lib/reactions';
import type { ArchiveItem } from '../../api/types';
import { Dot } from '../../components/domanda';
import { CaretLeft, CaretRight } from '../../components/icons';
import { Notice, OutlineButton } from '../../components/ui';
import { formatItalianDate } from '../../lib/dates';
import { messageFor } from '../../lib/errors.it';
import { useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';

/** Les thèmes du contenu actuel (content/questions.it.json). */
export const TEMI = [
  'Comunicazione',
  'Desideri',
  'Famiglia',
  'Futuro',
  'Quotidiano',
  'Ricordi',
  'Sogni',
];

export default function Archivio() {
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const couple = useCouple().data;
  const [tema, setTema] = useState<string | null>(null);
  const archive = useArchive(tema);
  const items = archive.data?.pages.flatMap((p) => p.items) ?? [];
  const head = archiveHeader(archive.data?.pages[0]?.stats ?? { together: 0, streak: 0 });
  const myName = couple?.me.firstName ?? me?.firstName ?? '';
  const partner = couple?.partner?.firstName ?? '';
  const shown = useShownError(archive);
  const err = shown instanceof ApiError ? shown.code : shown ? 'UNKNOWN' : null;
  // Themes to filter only once there is something to filter (or one is chosen):
  // never shown while loading and then taken away from an empty archive.
  const showThemes = !!tema || items.length > 0;

  const header = (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Indietro"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/domanda'))}
        style={styles.back}
      >
        <CaretLeft size={22} color={colors.bordeaux} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>
        Le vostre risposte passate
      </Text>
      {head.together && !tema ? <Text style={styles.sub}>{head.together}</Text> : null}
      {head.streak && !tema ? <Text style={styles.sub}>{head.streak}</Text> : null}
      {showThemes ? (
        <View style={styles.chips}>
          {TEMI.map((t) => {
            const on = tema === t;
            return (
              <Pressable
                key={t}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setTema(on ? null : t)}
                style={styles.chipHit}
              >
                <View style={[styles.chip, on ? styles.chipOn : styles.chipOff]}>
                  <Text style={[styles.chipText, { color: on ? colors.cream : colors.bordeaux }]}>
                    {t}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {err ? (
        <Notice text={messageFor(err)} action="Riprova" onAction={() => archive.refetch()} />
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
        gap: 10,
      }}
      data={items}
      keyExtractor={(i) => i.day}
      ListHeaderComponent={header}
      onEndReached={() =>
        archive.hasNextPage && !archive.isFetchingNextPage && void archive.fetchNextPage()
      }
      ListFooterComponent={
        archive.isFetching && !err ? (
          <ActivityIndicator color={colors.terracotta} style={{ marginTop: 16 }} />
        ) : undefined
      }
      ListEmptyComponent={
        archive.isPending || err ? undefined : tema ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Nessuna domanda di questo tema, per ora.</Text>
            <OutlineButton
              label="Mostra tutte"
              onPress={() => setTema(null)}
              style={{ marginTop: 8, height: 48, paddingHorizontal: 18 }}
            />
          </View>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Le vostre prime risposte arriveranno qui.</Text>
          </View>
        )
      }
      renderItem={({ item }) => <Row item={item} me={myName} partner={partner} />}
    />
  );
}

function Row({ item, me, partner }: { item: ArchiveItem; me: string; partner: string }) {
  const { left, row } = pastEvening(item);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/domanda/[day]', params: { day: item.day } })}
      style={({ pressed }) => [
        styles.row,
        left === 'none' && styles.rowOpen,
        pressed && { opacity: 0.9 },
      ]}
    >
      <View style={styles.rowHead}>
        <Text style={styles.rowLabel}>{`N° ${item.numero} · ${item.tema}`}</Text>
        <Text style={styles.rowDate}>{formatItalianDate(item.day)}</Text>
      </View>
      <Text style={styles.rowText}>{item.testo}</Text>
      <View style={styles.rowFoot}>
        {left === 'none' ? null : (
          <View style={{ flexDirection: 'row' }}>
            <Dot letter={me} me size={22} />
            {left === 'both' ? (
              <View style={styles.second}>
                <Dot letter={partner} me={false} size={22} />
              </View>
            ) : null}
          </View>
        )}
        <Text style={[styles.reread, left === 'none' && styles.pending]}>{row}</Text>
        <CaretRight size={16} color={left === 'none' ? colors.soft : colors.bordeaux} />
      </View>
    </Pressable>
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
  sub: { marginTop: 6, fontFamily: 'Nunito_400Regular', fontSize: 14, color: colors.soft },
  chips: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
  chipHit: { height: 48, justifyContent: 'center' },
  chip: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    borderWidth: 1,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.terracottaText, borderColor: colors.terracottaText },
  chipOff: { backgroundColor: colors.white, borderColor: 'rgba(201,168,106,.55)' },
  chipText: { fontFamily: 'Nunito_700Bold', fontSize: 13 },
  row: {
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    gap: 8,
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  // An evening with nothing to read again: there, without weight nor reproach.
  rowOpen: {
    backgroundColor: 'transparent',
    borderStyle: 'dashed',
    borderColor: 'rgba(201,168,106,.6)',
    shadowOpacity: 0,
  },
  rowHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowLabel: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.bordeaux,
  },
  rowDate: { fontFamily: 'Nunito_400Regular', fontSize: 12, color: colors.soft },
  rowText: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 20,
    lineHeight: 25,
    color: colors.ink,
  },
  rowFoot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  second: { marginLeft: -5, borderRadius: 12, borderWidth: 1.5, borderColor: colors.white },
  pending: { fontFamily: 'Nunito_600SemiBold', color: colors.soft },
  reread: { flex: 1, fontFamily: 'Nunito_800ExtraBold', fontSize: 13, color: colors.bordeaux },
  empty: {
    marginTop: 8,
    paddingVertical: 22,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: colors.creamWarm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(201,168,106,.7)',
    alignItems: 'center',
  },
  emptyTitle: {
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 22,
    lineHeight: 26,
    color: colors.bordeaux,
  },
});
