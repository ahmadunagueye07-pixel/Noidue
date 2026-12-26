// Un ricordo : la photo en grand (ou la vidéo, avec ses commandes), son titre,
// où et quand, et l'autre photo du jour pour une paire. Partager en fait une
// copie ; seul qui l'a ajouté peut le modifier ou le supprimer.
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { useDeleteMemory, useMemory } from '../../api/memory-hooks';
import type { MemoryDTO } from '../../api/types';
import { CaretLeft, PencilSimple, ShareNetwork, Trash } from '../../components/icons';
import { useToast } from '../../components/inizio';
import { MemoryImage } from '../../components/ricordi';
import { EditMemorySheet } from '../../components/ricordi-sheets';
import { ConfirmSheet } from '../../components/sheet';
import { Notice, TextButton } from '../../components/ui';
import { localDay } from '../../lib/dates';
import { messageFor } from '../../lib/errors.it';
import { downloadForShare } from '../../lib/media';
import { dailyLine, dayLabel, memoryLine, whoLine } from '../../lib/ricordi';
import { useCouple } from '../../state/session';
import { colors } from '../../theme/colors';

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'UNKNOWN');

const UTI: Record<string, string> = {
  'image/jpeg': 'public.jpeg',
  'video/mp4': 'public.mpeg-4',
  'video/quicktime': 'com.apple.quicktime-movie',
};

/** The memory's own shape, kept between a tall phone photo and a wide video. */
function ratioOf(m: MemoryDTO): number {
  const { width, height } = m.media;
  if (!width || !height) return m.kind === 'VIDEO' ? 16 / 9 : 4 / 5;
  return Math.min(1.8, Math.max(0.56, width / height));
}

/** Signed links last an hour: past half of it, the memory is read again before sharing. */
const LINK_FRESH_MS = 30 * 60_000;

/**
 * The video, streamed from its signed link and never kept on the phone. A
 * link read again (after a while away) takes over only while the video
 * waits: never in the middle of playing it.
 */
function MemoryVideo({ uri, ratio, label }: { uri: string; ratio: number; label: string }) {
  const [source, setSource] = useState(uri);
  const player = useVideoPlayer({ uri: source, useCaching: false }, (p) => {
    p.loop = false;
  });
  useEffect(() => {
    if (uri !== source && !player.playing) setSource(uri);
  }, [uri, source, player]);
  return (
    <VideoView
      player={player}
      nativeControls
      contentFit="contain"
      allowsPictureInPicture={false}
      fullscreenOptions={{ enable: true }}
      accessibilityLabel={label}
      style={[st.frame, { aspectRatio: ratio, backgroundColor: colors.ink }]}
    />
  );
}

function MediaBlock({
  memory,
  who,
  onShare,
  sharing,
}: {
  memory: MemoryDTO;
  /** « Marco · 18:47 » under a photo of the day; null for a memory. */
  who: string | null;
  onShare: () => void;
  sharing: boolean;
}) {
  const ratio = ratioOf(memory);
  const label =
    memory.kind === 'VIDEO'
      ? `Video${memory.title ? `: ${memory.title}` : ''}`
      : `Foto${memory.title ? `: ${memory.title}` : who ? ` di ${who}` : ''}`;
  return (
    <View style={{ marginTop: 18 }}>
      {memory.kind === 'VIDEO' ? (
        <MemoryVideo key={memory.id} uri={memory.media.url} ratio={ratio} label={label} />
      ) : (
        <View style={[st.frame, { aspectRatio: ratio }]}>
          <MemoryImage
            id={memory.id}
            uri={memory.media.url}
            size="full"
            fit="contain"
            label={label}
          />
        </View>
      )}
      {who ? <Text style={st.who}>{who}</Text> : null}
      {memory.caption ? (
        <Text style={[st.caption, { marginTop: who ? 2 : 10 }]}>«{memory.caption}»</Text>
      ) : null}
      {Platform.OS === 'web' ? null : (
        <TextButton
          label={sharing ? 'Un attimo…' : 'Condividi'}
          icon={ShareNetwork}
          onPress={onShare}
          style={{ alignSelf: 'flex-start', marginLeft: -16, marginTop: 2 }}
        />
      )}
    </View>
  );
}

export default function Ricordo() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const memoryId = typeof id === 'string' ? id : '';
  const detail = useMemory(memoryId);
  const couple = useCouple().data;
  const partnerName = couple?.partner?.firstName || 'il tuo partner';
  const projects = couple?.projects ?? [];
  const remove = useDeleteMemory();
  const [editing, setEditing] = useState<MemoryDTO | null>(null);
  const [asking, setAsking] = useState(false);
  const [sharing, setSharing] = useState<string | null>(null);
  const today = localDay();

  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/noi'));

  const share = async (shown: MemoryDTO) => {
    if (sharing) return;
    setSharing(shown.id);
    try {
      if (!(await Sharing.isAvailableAsync())) throw new ApiError('SHARE_FAILED', 0);
      let m = shown;
      if (Date.now() - detail.dataUpdatedAt > LINK_FRESH_MS) {
        const fresh = (await detail.refetch({ throwOnError: true })).data;
        m = [fresh?.memory, ...(fresh?.pair ?? [])].find((b) => b?.id === shown.id) ?? shown;
      }
      const uri = await downloadForShare(m.media.url, m.kind, m.media.mime);
      await Sharing.shareAsync(uri, {
        mimeType: m.media.mime,
        ...(UTI[m.media.mime] ? { UTI: UTI[m.media.mime] } : {}),
        dialogTitle: m.title ?? 'Foto del giorno',
      });
    } catch (e) {
      toast.show(messageFor(codeOf(e)));
    } finally {
      setSharing(null);
    }
  };

  const top = (
    <View style={st.top}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Indietro"
        onPress={back}
        style={({ pressed }) => [st.round, pressed && st.pressed]}
      >
        <CaretLeft size={22} color={colors.bordeaux} />
      </Pressable>
    </View>
  );

  const data = detail.data;
  let body: ReactNode;
  if (!data) {
    body = detail.error ? (
      <View style={{ marginTop: 18 }}>
        <Notice
          text={messageFor(codeOf(detail.error))}
          {...(codeOf(detail.error) === 'NOT_FOUND'
            ? { action: 'Torna indietro', onAction: back }
            : { action: 'Riprova', onAction: () => void detail.refetch() })}
        />
      </View>
    ) : (
      <View style={[st.frame, st.ghost, { marginTop: 18, aspectRatio: 4 / 5 }]} />
    );
  } else {
    const m = data.memory;
    // A pair reads as on Noi: the partner's photo first, then mine.
    const blocks = [m, ...data.pair].sort((a, b) => Number(a.mine) - Number(b.mine));
    const project = m.projectId ? projects.find((p) => p.id === m.projectId) : undefined;
    const title = m.daily ? 'Foto del giorno' : (m.title ?? 'Un ricordo');
    const line = m.daily
      ? data.pair.length
        ? dailyLine(m.day, today)
        : dayLabel(m.day, today)
      : memoryLine(m);
    body = (
      <>
        <Text accessibilityRole="header" style={st.title}>
          {title}
        </Text>
        <Text style={st.line}>{line}</Text>
        {m.daily ? null : (
          <Text style={st.by}>{m.mine ? 'Aggiunto da te' : `Aggiunto da ${partnerName}`}</Text>
        )}
        {project ? (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="I ricordi di questo progetto"
            onPress={() => router.push({ pathname: '/ricordi', params: { progetto: project.id } })}
            style={st.projectHit}
          >
            {({ pressed }) => (
              <View style={[st.project, pressed && { opacity: 0.8 }]}>
                <Text style={st.projectText} numberOfLines={1}>
                  {`Progetto · ${project.title}`}
                </Text>
              </View>
            )}
          </Pressable>
        ) : null}
        {blocks.map((b) => (
          <MediaBlock
            key={b.id}
            memory={b}
            who={b.daily ? whoLine(b, partnerName) : null}
            sharing={sharing === b.id}
            onShare={() => void share(b)}
          />
        ))}
        {blocks.some((b) => b.mine) ? (
          <View style={st.actions}>
            {!m.daily && m.mine ? (
              <TextButton
                label="Modifica"
                icon={PencilSimple}
                onPress={() => setEditing(m)}
                style={{ marginLeft: -16 }}
              />
            ) : null}
            <TextButton
              label={m.daily ? 'Elimina la tua foto' : 'Elimina'}
              icon={Trash}
              onPress={() => setAsking(true)}
              style={m.daily || !m.mine ? { marginLeft: -16 } : undefined}
            />
          </View>
        ) : null}
      </>
    );
  }

  const mineToDelete = data ? [data.memory, ...data.pair].find((b) => b.mine) : undefined;
  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView
        contentContainerStyle={{
          // On a tablet, the memory stays the size of a page, in the middle.
          width: '100%',
          maxWidth: 640,
          alignSelf: 'center',
          paddingTop: insets.top + 8,
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        {top}
        {body}
      </ScrollView>

      <ConfirmSheet
        open={asking}
        onClose={() => setAsking(false)}
        title={mineToDelete?.daily ? 'Eliminare la tua foto?' : 'Eliminare questo ricordo?'}
        text={
          !mineToDelete?.daily
            ? 'Sparisce da entrambi i telefoni, foto o video compreso. Non si può annullare.'
            : mineToDelete.day === today
              ? "Sparisce da entrambi i telefoni. Oggi potrai condividerne un'altra."
              : 'Sparisce da entrambi i telefoni, e quel giorno esce dai vostri ricordi. Non si può annullare.'
        }
        confirm="Elimina"
        cancel="Annulla"
        busy={remove.isPending}
        onConfirm={() => {
          if (!mineToDelete) return setAsking(false);
          remove.mutate(mineToDelete.id, {
            onSuccess: () => {
              setAsking(false);
              if (Platform.OS !== 'web')
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              back();
            },
            onError: (e) => {
              setAsking(false);
              toast.show(messageFor(codeOf(e)));
            },
          });
        }}
      />

      <EditMemorySheet
        memory={editing}
        onClose={() => setEditing(null)}
        projects={projects}
        today={today}
        onDone={() => {
          setEditing(null);
          toast.show('Ricordo aggiornato.');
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
  title: {
    marginTop: 4,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 32,
    lineHeight: 35,
    color: colors.bordeaux,
  },
  line: {
    marginTop: 6,
    fontFamily: 'Nunito_700Bold',
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkSoft,
  },
  by: {
    marginTop: 2,
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.soft,
  },
  // A 32-point pill in a 44-point touch area.
  projectHit: {
    marginTop: 4,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    minHeight: 44,
    justifyContent: 'center',
  },
  project: {
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(126,143,110,.17)',
    justifyContent: 'center',
  },
  projectText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 12, color: colors.ink },
  frame: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
    backgroundColor: 'rgba(233,195,192,.2)',
    overflow: 'hidden',
  },
  ghost: { backgroundColor: 'rgba(237,227,213,.6)' },
  who: { marginTop: 8, fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.ink },
  // The words that go with a memory read like the answers: Cormorant italic.
  caption: {
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 19,
    lineHeight: 25,
    color: colors.inkSoft,
  },
  actions: { marginTop: 18, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
