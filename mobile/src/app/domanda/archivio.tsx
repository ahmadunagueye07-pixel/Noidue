// Le vostre risposte passate — le journal du couple, en lecture seule.
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { useArchive } from '../../api/hooks';
import { archiveHeader, pastEvening } from '../../lib/reactions';
import { questionMeta } from '../../lib/rituale';
import type { ArchiveItem } from '../../api/types';
import { Avatar } from '../../components/avatar';
import { Chip } from '../../components/form';
import { PageHeader } from '../../components/header';
import { CaretRight } from '../../components/icons';
import { Notice, OutlineButton } from '../../components/ui';
import { formatItalianDate } from '../../lib/dates';
import { messageFor } from '../../lib/errors.it';
import { useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';
import { font, type } from '../../theme/type';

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
      <PageHeader
        title="Le vostre risposte passate"
        sub={tema ? null : [head.together, head.streak].filter(Boolean).join('\n')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/domanda'))}
      />
      {showThemes ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.themes}
          contentContainerStyle={styles.themesRow}
        >
          {TEMI.map((t) => (
            <Chip
              key={t}
              label={t}
              on={tema === t}
              onPress={() => setTema(tema === t ? null : t)}
            />
          ))}
        </ScrollView>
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
              style={{ marginTop: 14, minHeight: 48 }}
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
        <Text style={styles.rowLabel}>{questionMeta(item)}</Text>
        <Text style={styles.rowDate}>{formatItalianDate(item.day)}</Text>
      </View>
      <Text style={styles.rowText}>{item.testo}</Text>
      <View style={styles.rowFoot}>
        {left === 'none' ? null : (
          <View style={{ flexDirection: 'row' }}>
            <Avatar name={me} who="me" size={22} />
            {left === 'both' ? (
              <View style={styles.second}>
                <Avatar name={partner} who="partner" size={22} />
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
  // Edge to edge: a theme that goes under the side says that there are more.
  themes: { marginTop: 16, marginBottom: 6, marginHorizontal: -20, flexGrow: 0 },
  themesRow: { gap: 8, paddingHorizontal: 20 },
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
  rowLabel: { ...type.label, color: colors.bordeaux },
  rowDate: { ...type.small, color: colors.soft },
  rowText: { ...type.card, color: colors.ink },
  rowFoot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  second: { marginLeft: -5, borderRadius: 12, borderWidth: 1.5, borderColor: colors.white },
  pending: { fontFamily: font.strong, color: colors.soft },
  reread: { ...type.label, flex: 1, color: colors.bordeaux },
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
  emptyTitle: { ...type.card, textAlign: 'center', color: colors.bordeaux },
});
