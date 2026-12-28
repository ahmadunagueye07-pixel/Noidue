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
import { PageHeader, PillButton } from '../../components/header';
import { ImageSquare, Plus } from '../../components/icons';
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
import { type } from '../../theme/type';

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
      <PageHeader
        over={projectId ? 'I ricordi del progetto' : null}
        title={projectId ? (project?.title ?? 'Un progetto') : 'I vostri ricordi'}
        onBack={back}
        action={
          // An empty album says it itself, with its own button.
          first?.enabled && items.length > 0 ? (
            <PillButton
              icon={Plus}
              label="Aggiungi"
              a11y="Aggiungi un ricordo"
              onPress={() => setAdding(true)}
            />
          ) : null
        }
      />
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
        <View pointerEvents="none" style={st.arches}>
          <View style={st.archBehind}>
            <ArchFrame width={92} height={116} tint="rgba(237,227,213,.7)" />
          </View>
          <View style={st.archFront}>
            <ArchFrame width={104} height={132} tint={colors.blush}>
              <View style={st.archIcon}>
                <ImageSquare size={30} color={colors.bordeaux} />
              </View>
            </ArchFrame>
          </View>
        </View>
        <Text style={st.emptyTitle}>
          {projectId
            ? 'Ancora nessun ricordo per questo progetto.'
            : 'Il vostro primo ricordo arriverà qui.'}
        </Text>
        <Text style={st.emptySub}>Una foto, o un video fino a un minuto. Solo per voi due.</Text>
        <PrimaryButton
          label="Aggiungi un ricordo"
          icon={Plus}
          onPress={() => setAdding(true)}
          style={{ marginTop: 24, alignSelf: 'stretch' }}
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  empty: { marginTop: 28, alignItems: 'center' },
  arches: { flexDirection: 'row', alignItems: 'flex-end' },
  archBehind: { transform: [{ rotate: '-7deg' }] },
  archFront: { marginLeft: -30, transform: [{ rotate: '4deg' }] },
  archIcon: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { ...type.title, marginTop: 26, textAlign: 'center', color: colors.bordeaux },
  emptySub: { ...type.body, marginTop: 8, textAlign: 'center', color: colors.soft },
});
