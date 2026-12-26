// I vostri ricordi — tout l'album (ou celui d'un projet), du plus récent au
// plus ancien : chaque souvenir sous son arche, les deux photos d'un jour
// côte à côte. On peut aussi ajouter un souvenir d'ici.
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { albumKey, useAlbum } from '../../api/memory-hooks';
import type { AlbumEntryDTO } from '../../api/types';
import { CaretLeft, Plus } from '../../components/icons';
import { useToast } from '../../components/inizio';
import { ArchFrame, EntryTile } from '../../components/ricordi';
import { MemorySheet } from '../../components/ricordi-sheets';
import { Notice, PrimaryButton } from '../../components/ui';
import { localDay } from '../../lib/dates';
import { messageFor } from '../../lib/errors.it';
import { entryKey } from '../../lib/ricordi';
import { usePull, useShownError } from '../../state/live';
import { useCouple } from '../../state/session';
import { colors } from '../../theme/colors';

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'UNKNOWN');
/** Widest the album grows, margins included. */
const MAX_W = 640;

export default function Ricordi() {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const { progetto } = useLocalSearchParams<{ progetto?: string }>();
  const projectId = typeof progetto === 'string' && progetto ? progetto : null;
  const projects = useCouple().data?.projects ?? [];
  const project = projectId ? (projects.find((p) => p.id === projectId) ?? null) : null;
  const album = useAlbum(projectId);
  const [adding, setAdding] = useState(false);

  // Two arches a row, as wide as the screen allows (a tablet keeps them calm).
  const col = Math.floor((Math.min(width, MAX_W) - 40 - 14) / 2);
  const tileH = Math.round(col * 1.27);
  const first = album.data?.pages[0];
  const items = album.data?.pages.flatMap((p) => p.items) ?? [];
  const today = first?.today ?? localDay();
  const shown = useShownError(album);
  const err = shown ? codeOf(shown) : null;
  const refresh = () => qc.invalidateQueries({ queryKey: albumKey });
  const pull = usePull(refresh);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/noi'));
  const open = (e: AlbumEntryDTO) => {
    const m = e.type === 'memory' ? e.memory : e.photos[0];
    if (m) router.push({ pathname: '/ricordi/[id]', params: { id: m.id } });
  };

  const header = (
    <View style={{ marginBottom: 6 }}>
      <View style={st.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Indietro"
          onPress={back}
          style={({ pressed }) => [st.round, pressed && st.pressed]}
        >
          <CaretLeft size={22} color={colors.bordeaux} />
        </Pressable>
        {first?.enabled ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Aggiungi un ricordo"
            onPress={() => setAdding(true)}
            style={({ pressed }) => [st.add, pressed && st.pressed]}
          >
            <Plus size={18} color={colors.bordeaux} />
            <Text style={st.addText}>Aggiungi</Text>
          </Pressable>
        ) : null}
      </View>
      {projectId ? <Text style={st.eyebrow}>I ricordi del progetto</Text> : null}
      <Text accessibilityRole="header" style={st.title}>
        {projectId ? (project?.title ?? 'Un progetto') : 'I vostri ricordi'}
      </Text>
      {first && !first.enabled ? (
        <View style={{ marginTop: 14 }}>
          <Notice text={messageFor('STORAGE_NOT_CONFIGURED')} />
        </View>
      ) : null}
      {err && !album.data ? (
        <View style={{ marginTop: 14 }}>
          <Notice text={messageFor(err)} action="Riprova" onAction={refresh} />
        </View>
      ) : null}
    </View>
  );

  const empty =
    album.isPending && !err ? (
      <View style={st.grid}>
        {[0, 1, 2, 3].map((i) => (
          <ArchFrame key={i} width={col} height={tileH} tint="rgba(237,227,213,.6)" />
        ))}
      </View>
    ) : first?.enabled && !err ? (
      <View style={st.empty}>
        <Text style={st.emptyTitle}>
          {projectId
            ? 'Ancora nessun ricordo per questo progetto.'
            : 'Il vostro primo ricordo arriverà qui.'}
        </Text>
        <Text style={st.emptySub}>
          Una foto, o un video fino a un minuto. Lo vedete tutti e due.
        </Text>
        <PrimaryButton
          label="Aggiungi un ricordo"
          icon={Plus}
          onPress={() => setAdding(true)}
          style={{ marginTop: 18, alignSelf: 'stretch' }}
        />
      </View>
    ) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{
          // On a tablet, the two columns stay together in the middle.
          width: '100%',
          maxWidth: MAX_W,
          alignSelf: 'center',
          paddingTop: insets.top + 8,
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 28,
          gap: 18,
        }}
        columnWrapperStyle={{ gap: 14 }}
        numColumns={2}
        data={items}
        keyExtractor={entryKey}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        renderItem={({ item }) => (
          <EntryTile
            entry={item}
            today={today}
            width={col}
            height={tileH}
            onPress={() => open(item)}
          />
        )}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (album.hasNextPage && !album.isFetchingNextPage) void album.fetchNextPage();
        }}
        ListFooterComponent={
          album.isFetchingNextPage ? (
            <ActivityIndicator color={colors.terracotta} style={{ marginTop: 8 }} />
          ) : album.error && album.data ? (
            <Notice
              text={messageFor(codeOf(album.error))}
              action="Riprova"
              onAction={() => (album.hasNextPage ? album.fetchNextPage() : refresh())}
            />
          ) : undefined
        }
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={colors.terracotta}
          />
        }
      />
      <MemorySheet
        open={adding}
        onClose={() => setAdding(false)}
        projects={projects}
        projectId={projectId}
        today={today}
        onDone={(message) => {
          setAdding(false);
          if (Platform.OS !== 'web')
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          toast.show(message);
        }}
      />
      {toast.node}
    </View>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: {
    marginLeft: -12,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: 'rgba(110,36,52,.06)' },
  add: {
    height: 44,
    paddingHorizontal: 14,
    marginRight: -8,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
  eyebrow: {
    marginTop: 4,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.soft,
  },
  title: {
    marginTop: 4,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 32,
    lineHeight: 35,
    color: colors.bordeaux,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  empty: { marginTop: 18, alignItems: 'flex-start' },
  emptyTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 16, color: colors.ink },
  emptySub: {
    marginTop: 4,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.soft,
  },
});
