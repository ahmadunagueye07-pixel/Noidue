// I vostri ricordi, foto del giorno e giardino segreto dans Noi (maquette
// « Noi ») : la carte du jardin, les deux arches de la photo du jour, le
// défilement des souvenirs et les vignettes d'un projet. Une image se garde
// par l'id du souvenir (cacheKey) : le lien signé change à chaque lecture,
// une photo déjà vue ne se retélécharge pas.
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import type { Icon } from 'phosphor-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { AlbumEntryDTO, MemoriesDTO, MemoryDTO, ProjectPhotosDTO } from '../api/types';
import {
  dailyStatus,
  durationText,
  entryKey,
  entryLabel,
  entryLine,
  entryTitle,
  projectTiles,
  whoLine,
} from '../lib/ricordi';
import { colors } from '../theme/colors';
import { Camera, CaretRight, Images, LockSimple, Plant, Play, Plus, ScanSmiley } from './icons';

const GOLD = 'rgba(201,168,106,.55)';
const GOLD_SOFT = 'rgba(201,168,106,.35)';
const ROSE_TINT = 'rgba(233,195,192,.28)';
const PRESSED = 'rgba(196,102,59,.08)';

// ── Images ─────────────────────────────────────────────────────────────────

/** A memory's picture, kept by its id (`thumb` or `full`), never by its signed link. */
export function MemoryImage({
  id,
  uri,
  size,
  fit = 'cover',
  label,
}: {
  id: string;
  uri: string;
  size: 'thumb' | 'full';
  fit?: 'cover' | 'contain';
  label?: string;
}) {
  const key = `${id}:${size}`;
  return (
    <Image
      source={{ uri, cacheKey: key }}
      recyclingKey={key}
      contentFit={fit}
      transition={150}
      style={StyleSheet.absoluteFill}
      accessible={!!label}
      {...(label ? { accessibilityLabel: label } : {})}
    />
  );
}

/** The small round « play » on a video's thumbnail, with its length. */
export function PlayBadge({ durationMs, small }: { durationMs?: number | null; small?: boolean }) {
  const length = durationText(durationMs ?? null);
  return (
    <View style={[st.play, small && st.playSmall]} pointerEvents="none">
      <Play size={small ? 12 : 14} color={colors.cream} weight="fill" />
      {length && !small ? <Text style={st.playText}>{length}</Text> : null}
    </View>
  );
}

// ── Arches ─────────────────────────────────────────────────────────────────

/** An arch frame (round top, soft bottom corners) that clips the picture inside. */
export function ArchFrame({
  width,
  height,
  tint = ROSE_TINT,
  children,
}: {
  width: number;
  height: number;
  tint?: string;
  children?: ReactNode;
}) {
  return (
    <View
      style={{
        width,
        height,
        borderTopLeftRadius: width / 2,
        borderTopRightRadius: width / 2,
        borderBottomLeftRadius: 14,
        borderBottomRightRadius: 14,
        borderWidth: 1,
        borderColor: GOLD,
        backgroundColor: tint,
        overflow: 'hidden',
      }}
    >
      {children}
    </View>
  );
}

/** The dashed arch of « Aggiungi … » (drawn: a dashed border cannot follow two radii). */
function DashedArch({ width, height }: { width: number; height: number }) {
  const r = width / 2;
  const b = 14;
  const d = [
    `M0.75 ${r}`,
    `A${r - 0.75} ${r - 0.75} 0 0 1 ${width - 0.75} ${r}`,
    `L${width - 0.75} ${height - b}`,
    `Q${width - 0.75} ${height - 0.75} ${width - b} ${height - 0.75}`,
    `L${b} ${height - 0.75}`,
    `Q0.75 ${height - 0.75} 0.75 ${height - b}`,
    'Z',
  ].join(' ');
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path
        d={d}
        fill={colors.creamWarm}
        stroke={colors.gold}
        strokeWidth={1.5}
        strokeDasharray="6 5"
      />
    </Svg>
  );
}

function AddArch({
  width,
  height,
  label,
  icon: I,
  onPress,
}: {
  width: number;
  height: number;
  label: string;
  icon: Icon;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [{ width, height }, pressed && { opacity: 0.85 }]}
    >
      <DashedArch width={width} height={height} />
      <View style={st.addInner}>
        <I size={26} color={colors.bordeaux} />
        <Text style={st.addText}>{label}</Text>
      </View>
    </Pressable>
  );
}

// ── Il tuo giardino segreto ────────────────────────────────────────────────

export function GardenCard({
  partnerName,
  lockOn,
  checking,
  checkingLine,
  onPress,
}: {
  partnerName: string;
  /** The app's lock is on: the garden opens with it. Off: a tap turns it on first. */
  lockOn: boolean;
  /** Face ID, the fingerprint or the code is being asked. */
  checking: boolean;
  /** « Face ID… » while the sensor reads. */
  checkingLine: string;
  onPress: () => void;
}) {
  const line = checking
    ? checkingLine
    : lockOn
      ? `Solo per te. ${partnerName} non lo vede.`
      : 'Solo per te: si apre con il blocco di Noidue. Tocca per attivarlo.';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Il tuo giardino segreto"
      accessibilityHint={
        lockOn
          ? `Si apre con lo sblocco. ${partnerName} non lo vede.`
          : 'Attiva il blocco di Noidue, poi si apre.'
      }
      accessibilityState={{ busy: checking }}
      disabled={checking}
      onPress={onPress}
      style={({ pressed }) => [st.garden, pressed && { backgroundColor: PRESSED }]}
    >
      <View style={st.gardenIcon}>
        <Plant size={22} color={colors.bordeaux} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.gardenTitle}>Il tuo giardino segreto</Text>
        <Text style={st.gardenLine}>{line}</Text>
      </View>
      <View style={st.gardenLock}>
        {checking ? (
          <ScanSmiley size={24} color={colors.bordeaux} />
        ) : (
          <LockSimple size={20} color={colors.bordeaux} />
        )}
      </View>
    </Pressable>
  );
}

// ── Foto del giorno ────────────────────────────────────────────────────────

function DailySlot({
  memory,
  width,
  who,
  onOpen,
}: {
  memory: MemoryDTO;
  width: number;
  who: string;
  onOpen: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={`Foto del giorno, ${who}${memory.caption ? `. ${memory.caption}` : ''}`}
      onPress={onOpen}
      style={({ pressed }) => [{ width }, pressed && { opacity: 0.88 }]}
    >
      <ArchFrame width={width} height={168}>
        <MemoryImage id={memory.id} uri={memory.media.thumbUrl} size="thumb" />
      </ArchFrame>
      <Text style={st.who} numberOfLines={1}>
        {who}
      </Text>
      {memory.caption ? (
        <Text style={st.caption} numberOfLines={2}>
          «{memory.caption}»
        </Text>
      ) : null}
    </Pressable>
  );
}

export function DailyPhotos({
  daily,
  partnerName,
  onAdd,
  onOpen,
}: {
  daily: MemoriesDTO['daily'];
  partnerName: string;
  onAdd: () => void;
  onOpen: (m: MemoryDTO) => void;
}) {
  const { width } = useWindowDimensions();
  // Screen padding 20 + card padding 16 on each side, 10 between the two arches.
  const col = Math.max(120, Math.floor((Math.min(width, 560) - 72 - 10) / 2));
  const status = dailyStatus(daily);
  const { mine, partner } = daily;
  return (
    <View style={[st.card, { marginTop: 12 }]}>
      <View style={st.dailyHead}>
        <Text style={st.cardTitle}>Foto del giorno</Text>
        <Text style={st.status}>{status.label}</Text>
      </View>
      <View style={st.dailyGrid}>
        {partner ? (
          <DailySlot
            memory={partner}
            width={col}
            who={whoLine(partner, partnerName)}
            onOpen={() => onOpen(partner)}
          />
        ) : (
          <View style={{ width: col }}>
            <ArchFrame width={col} height={168}>
              <View style={st.waiting}>
                <Text style={st.waitingText}>{`${partnerName} non l'ha ancora condivisa`}</Text>
              </View>
            </ArchFrame>
          </View>
        )}
        {mine ? (
          <DailySlot
            memory={mine}
            width={col}
            who={whoLine(mine, partnerName)}
            onOpen={() => onOpen(mine)}
          />
        ) : (
          <AddArch width={col} height={168} label="Aggiungi la tua" icon={Camera} onPress={onAdd} />
        )}
      </View>
      <Text style={st.note}>{status.note}</Text>
    </View>
  );
}

// ── I vostri ricordi ───────────────────────────────────────────────────────

const ROW_W = 118;
const ROW_H = 150;

/** One entry of the album: a memory, or the two photos of a day side by side. */
export function EntryTile({
  entry,
  today,
  width,
  height,
  onPress,
}: {
  entry: AlbumEntryDTO;
  today: string;
  width: number;
  height: number;
  onPress: () => void;
}) {
  const photos = entry.type === 'daily' ? entry.photos.slice(0, 2) : [entry.memory];
  const video = entry.type === 'memory' && entry.memory.kind === 'VIDEO';
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={entryLabel(entry, today)}
      onPress={onPress}
      style={({ pressed }) => [{ width }, pressed && { opacity: 0.88 }]}
    >
      <ArchFrame width={width} height={height}>
        <View style={{ flex: 1, flexDirection: 'row' }}>
          {photos.map((m) => (
            <View key={m.id} style={{ flex: 1 }}>
              <MemoryImage id={m.id} uri={m.media.thumbUrl} size="thumb" />
            </View>
          ))}
        </View>
        {video && entry.type === 'memory' ? (
          <View style={st.playCorner}>
            <PlayBadge durationMs={entry.memory.media.durationMs} small />
          </View>
        ) : null}
      </ArchFrame>
      <Text style={st.entryTitle} numberOfLines={1}>
        {entryTitle(entry)}
      </Text>
      <Text style={st.entryLine} numberOfLines={2}>
        {entryLine(entry, today)}
      </Text>
    </Pressable>
  );
}

function AllArch({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Tutti i ricordi"
      onPress={onPress}
      style={({ pressed }) => [{ width: ROW_W }, pressed && { opacity: 0.85 }]}
    >
      <ArchFrame width={ROW_W} height={ROW_H} tint={colors.white}>
        <View style={st.addInner}>
          <Images size={26} color={colors.bordeaux} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Text style={st.addText}>Tutti</Text>
            <CaretRight size={14} color={colors.bordeaux} />
          </View>
        </View>
      </ArchFrame>
      <Text style={st.entryTitle}>Tutti i ricordi</Text>
    </Pressable>
  );
}

export function MemoriesRow({
  items,
  today,
  onOpen,
  onAll,
  onAdd,
}: {
  items: AlbumEntryDTO[];
  today: string;
  onOpen: (entry: AlbumEntryDTO) => void;
  onAll: () => void;
  onAdd: () => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -20, marginTop: 12 }}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 4, gap: 12 }}
    >
      <View style={{ width: ROW_W }}>
        <AddArch width={ROW_W} height={ROW_H} label="Aggiungi" icon={Plus} onPress={onAdd} />
        <Text style={st.entryTitle}>Un nuovo ricordo</Text>
        <Text style={st.entryLine}>Foto o video</Text>
      </View>
      {items.map((e) => (
        <EntryTile
          key={entryKey(e)}
          entry={e}
          today={today}
          width={ROW_W}
          height={ROW_H}
          onPress={() => onOpen(e)}
        />
      ))}
      {items.length > 0 ? <AllArch onPress={onAll} /> : null}
    </ScrollView>
  );
}

/** While the memories load: the arches, empty. */
export function MemoriesSkeleton() {
  return (
    <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
      {[0, 1, 2].map((i) => (
        <ArchFrame key={i} width={ROW_W} height={ROW_H} tint="rgba(237,227,213,.6)" />
      ))}
    </View>
  );
}

export function MemoriesTitle() {
  return (
    <Text style={st.sectionTitle} accessibilityRole="header">
      I vostri ricordi
    </Text>
  );
}

// ── Le foto di un progetto ─────────────────────────────────────────────────

export function ProjectPhotos({
  photos,
  onOpen,
  onMore,
  onAdd,
}: {
  photos: ProjectPhotosDTO | undefined;
  onOpen: (id: string) => void;
  onMore: () => void;
  onAdd: () => void;
}) {
  const tiles = projectTiles(photos);
  const spare = 3 - tiles.photos.length - (tiles.photos.length < 3 ? 1 : 0);
  return (
    <View style={{ gap: 4 }}>
      <View style={st.tiles}>
        {tiles.photos.map((p, i) => {
          const more = i === 2 && tiles.more > 0;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="imagebutton"
              accessibilityLabel={
                more
                  ? `Altri ${tiles.more} ricordi del progetto`
                  : `${p.kind === 'VIDEO' ? 'Video' : 'Foto'}${p.title ? `: ${p.title}` : ''}`
              }
              onPress={() => (more ? onMore() : onOpen(p.id))}
              style={({ pressed }) => [st.tile, pressed && { opacity: 0.88 }]}
            >
              <MemoryImage id={p.id} uri={p.thumbUrl} size="thumb" />
              {p.kind === 'VIDEO' && !more ? (
                <View style={st.playCorner}>
                  <PlayBadge small />
                </View>
              ) : null}
              {more ? (
                <View style={st.more}>
                  <Text style={st.moreText}>+{tiles.more}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {tiles.photos.length < 3 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Aggiungi una foto al progetto"
            onPress={onAdd}
            style={({ pressed }) => [st.tile, st.addTile, pressed && { backgroundColor: PRESSED }]}
          >
            <Plus size={20} color={colors.bordeaux} />
            <Text style={st.addTileText}>Aggiungi una foto</Text>
          </Pressable>
        ) : null}
        {Array.from({ length: Math.max(0, spare) }, (_, i) => (
          <View key={`spare-${i}`} style={st.tileSpare} />
        ))}
      </View>
      {tiles.photos.length >= 3 ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAdd}
          hitSlop={8}
          style={({ pressed }) => [st.addLine, pressed && { opacity: 0.7 }]}
        >
          <Plus size={16} color={colors.terracottaText} />
          <Text style={st.addLineText}>Aggiungi una foto</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.4)',
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  sectionTitle: {
    marginTop: 28,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    lineHeight: 31,
    color: colors.bordeaux,
  },
  cardTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.ink },
  dailyHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  status: { fontFamily: 'Nunito_700Bold', fontSize: 12, color: colors.soft },
  dailyGrid: { marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  who: { marginTop: 6, fontFamily: 'Nunito_800ExtraBold', fontSize: 13, color: colors.ink },
  caption: { fontFamily: 'Nunito_400Regular', fontSize: 12, lineHeight: 16, color: colors.soft },
  note: {
    marginTop: 10,
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 19,
    color: colors.soft,
  },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', padding: 14 },
  waitingText: {
    fontFamily: 'Nunito_600SemiBold',
    fontSize: 12,
    lineHeight: 16,
    color: colors.soft,
    textAlign: 'center',
  },
  addInner: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  addText: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 14,
    color: colors.bordeaux,
    textAlign: 'center',
  },
  play: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(43,33,30,.6)',
  },
  playSmall: { width: 24, height: 24, paddingHorizontal: 0, justifyContent: 'center' },
  playText: { fontFamily: 'Nunito_700Bold', fontSize: 12, color: colors.cream },
  playCorner: { position: 'absolute', left: 8, bottom: 8 },
  entryTitle: { marginTop: 8, fontFamily: 'Nunito_800ExtraBold', fontSize: 13, color: colors.ink },
  entryLine: {
    marginTop: 1,
    fontFamily: 'Nunito_400Regular',
    fontSize: 12,
    lineHeight: 16,
    color: colors.soft,
  },
  garden: {
    marginTop: 12,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: GOLD_SOFT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  gardenIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(126,143,110,.17)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gardenTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.ink },
  gardenLine: {
    marginTop: 2,
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.soft,
  },
  gardenLock: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.4)',
    backgroundColor: ROSE_TINT,
    overflow: 'hidden',
  },
  tileSpare: { flex: 1, aspectRatio: 1 },
  addTile: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 6,
    borderStyle: 'dashed',
    borderColor: colors.gold,
    backgroundColor: colors.creamWarm,
  },
  addTileText: {
    fontFamily: 'Nunito_700Bold',
    fontSize: 12,
    lineHeight: 15,
    color: colors.bordeaux,
    textAlign: 'center',
  },
  more: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    // Even over a white sky, the cream « +N » keeps 3:1 (large bold text).
    backgroundColor: 'rgba(43,33,30,.6)',
  },
  moreText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 20, color: colors.cream },
  addLine: {
    alignSelf: 'flex-start',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addLineText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.terracottaText },
});
