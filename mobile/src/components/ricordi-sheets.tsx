// Feuilles des souvenirs : la foto del giorno et « Aggiungi un ricordo ».
// Choisir (fotocamera ou galleria), préparer (photo redessinée sans GPS,
// vidéo vérifiée), voir, puis envoyer avec sa progression. Fermer arrête un
// envoi en cours ; les fichiers temporaires partent dès qu'ils ne servent plus.
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api/client';
import { memoriesKey, useAddDailyPhoto, useAddMemory, useUpdateMemory } from '../api/memory-hooks';
import type { LifeProjectDTO, MemoryDTO } from '../api/types';
import { toDateInput } from '../lib/dates';
import { messageFor } from '../lib/errors.it';
import {
  discardMedia,
  newJob,
  pickMedia,
  prepareMedia,
  type MediaSource,
  type Prepared,
  type UploadJob,
} from '../lib/media';
import { discardFiles, isWeb } from '../lib/media-files';
import { MEDIA, captionForm, memoryForm } from '../lib/media-rules';
import { colors } from '../theme/colors';
import type { Icon } from 'phosphor-react-native';
import { Camera, ImageSquare } from './icons';
import { ArchFrame, PlayBadge } from './ricordi';
import { Sheet, sheet } from './sheet';
import { Field, PrimaryButton, TextButton } from './ui';

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'UNKNOWN');

// ── Le fichier choisi ──────────────────────────────────────────────────────

export interface MediaDraft {
  prepared: Prepared | null;
  preparing: boolean;
  /** Why the last choice could not be used ('' : none). */
  problem: string;
  choose(source: MediaSource): void;
  /** Deletes the temporary files and starts over. */
  clear(): void;
}

/**
 * One photo or video being chosen. A choice that arrives after the sheet was
 * closed (or after another choice) is deleted at once, never shown.
 */
export function useMediaDraft(allowVideo: boolean): MediaDraft {
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState('');
  const turn = useRef(0);
  const held = useRef<Prepared | null>(null);

  const clear = useCallback(() => {
    turn.current++;
    discardMedia(held.current);
    held.current = null;
    setPrepared(null);
    setPreparing(false);
    setProblem('');
  }, []);

  useEffect(
    () => () => {
      turn.current++;
      discardMedia(held.current);
      held.current = null;
    },
    [],
  );

  const choose = useCallback(
    (source: MediaSource) => {
      const mine = ++turn.current;
      setProblem('');
      setPreparing(true);
      void (async () => {
        try {
          const asset = await pickMedia(source, allowVideo);
          if (mine !== turn.current) {
            if (asset) discardFiles([asset.uri]);
            return;
          }
          if (!asset) return setPreparing(false);
          const next = await prepareMedia(asset, allowVideo);
          if (mine !== turn.current) return discardMedia(next);
          discardMedia(held.current);
          held.current = next;
          setPrepared(next);
          setPreparing(false);
        } catch (e) {
          if (mine !== turn.current) return;
          setPreparing(false);
          setProblem(codeOf(e));
        }
      })();
    },
    [allowVideo],
  );

  return { prepared, preparing, problem, choose, clear };
}

// ── Briques ────────────────────────────────────────────────────────────────

function Hint({ text }: { text: string }) {
  return text ? (
    <Text accessibilityRole="alert" style={m.hint}>
      {text}
    </Text>
  ) : null;
}

/** The reason a choice failed, with the way to the phone's settings for the camera. */
export function Problem({ code }: { code: string }) {
  if (!code) return null;
  return (
    <View>
      <Hint text={messageFor(code)} />
      {code === 'CAMERA_PERMISSION' ? (
        <TextButton
          label="Apri le Impostazioni"
          onPress={() => void Linking.openSettings().catch(() => undefined)}
          style={{ alignSelf: 'flex-start', marginTop: 4 }}
        />
      ) : null}
    </View>
  );
}

function SourceRow({
  icon: I,
  title,
  line,
  onPress,
}: {
  icon: Icon;
  title: string;
  line: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={line}
      onPress={onPress}
      style={({ pressed }) => [m.source, pressed && { backgroundColor: 'rgba(196,102,59,.08)' }]}
    >
      <View style={m.sourceIcon}>
        <I size={22} color={colors.bordeaux} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={m.sourceTitle}>{title}</Text>
        <Text style={m.sourceLine}>{line}</Text>
      </View>
    </Pressable>
  );
}

export function SourceChoice({
  video,
  preparing,
  onChoose,
}: {
  video: boolean;
  preparing: boolean;
  onChoose: (source: MediaSource) => void;
}) {
  if (isWeb) return <Hint text={messageFor('APP_ONLY')} />;
  if (preparing)
    return (
      <View style={m.preparing} accessibilityLiveRegion="polite">
        <ActivityIndicator color={colors.bordeaux} />
        <Text style={m.preparingText}>Un attimo…</Text>
      </View>
    );
  return (
    <View style={m.sources}>
      <SourceRow
        icon={Camera}
        title="Scatta una foto"
        line="Con la fotocamera, adesso."
        onPress={() => onChoose('camera')}
      />
      <SourceRow
        icon={ImageSquare}
        title="Scegli dalla galleria"
        line={video ? 'Una foto, o un video fino a un minuto.' : 'Una foto che hai già.'}
        onPress={() => onChoose('library')}
      />
    </View>
  );
}

/** What will be sent, in the same arch as on Noi. Never cached: it is a temporary file. */
function Preview({
  prepared,
  onChange,
  busy,
}: {
  prepared: Prepared;
  onChange: () => void;
  busy: boolean;
}) {
  const video = prepared.kind === 'VIDEO';
  return (
    <View style={m.preview}>
      <ArchFrame width={168} height={204}>
        <Image
          source={{ uri: video ? prepared.thumb.uri : prepared.file.uri }}
          cachePolicy="none"
          contentFit="cover"
          style={StyleSheet.absoluteFill}
          accessible
          accessibilityLabel={video ? 'Il video scelto' : 'La foto scelta'}
        />
        {video ? (
          <View style={m.previewPlay}>
            <PlayBadge durationMs={prepared.durationMs} />
          </View>
        ) : null}
      </ArchFrame>
      {busy ? null : (
        <TextButton
          label={video ? 'Cambia video' : 'Cambia foto'}
          onPress={onChange}
          style={{ marginTop: 4 }}
        />
      )}
    </View>
  );
}

/** Sending: keeps the link between two tries, stops when the sheet closes. */
function useSending() {
  const job = useRef<UploadJob | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const start = (purpose: UploadJob['purpose'], prepared: Prepared) => {
    if (job.current?.prepared !== prepared) job.current = newJob(purpose, prepared);
    const controller = new AbortController();
    abort.current = controller;
    setProgress(0);
    return { job: job.current, controller };
  };
  const forget = () => {
    job.current = null;
    setProgress(null);
  };
  const stop = () => abort.current?.abort();
  return { progress, setProgress, start, forget, stop };
}

const sendingLabel = (progress: number | null) =>
  progress != null && progress > 0 && progress < 100 ? `Invio… ${progress}%` : 'Un attimo…';

// ── Foto del giorno ────────────────────────────────────────────────────────

export function DailyPhotoSheet({
  open,
  onClose,
  partnerName,
  partnerShared,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  partnerName: string;
  /** The partner's photo of today is there: mine completes the pair. */
  partnerShared: boolean;
  /** Closes the sheet and tells how it went (a toast on Noi). */
  onDone: (message: string) => void;
}) {
  const qc = useQueryClient();
  const draft = useMediaDraft(false);
  const add = useAddDailyPhoto();
  const sending = useSending();
  const [caption, setCaption] = useState('');
  const [hint, setHint] = useState('');
  const busy = add.isPending;

  const reset = () => {
    draft.clear();
    sending.forget();
    setCaption('');
    setHint('');
  };

  const close = () => {
    // A send in progress stops; its end (cancelled or already saved) cleans up.
    if (busy) sending.stop();
    else reset();
    onClose();
  };

  const send = () => {
    const p = draft.prepared;
    if (!p || busy) return;
    const c = captionForm(caption);
    if (!c.ok) return setHint(c.error);
    setHint('');
    const { job, controller } = sending.start('daily', p);
    add.mutate(
      { job, caption: c.value, onProgress: sending.setProgress, signal: controller.signal },
      {
        onSuccess: () => {
          reset();
          onDone(
            partnerShared
              ? 'Foto del giorno salvata nei ricordi.'
              : `Foto condivisa con ${partnerName}.`,
          );
        },
        onError: (e) => {
          const code = codeOf(e);
          if (controller.signal.aborted) return reset();
          sending.setProgress(null);
          if (code === 'DAILY_EXISTS') {
            reset();
            void qc.invalidateQueries({ queryKey: memoriesKey });
            return onDone(messageFor(code));
          }
          setHint(messageFor(code));
        },
      },
    );
  };

  const p = draft.prepared;
  return (
    <Sheet open={open} onClose={close} title="La tua foto di oggi">
      <Text style={sheet.sub}>
        {partnerShared
          ? `${partnerName} ha già condiviso la sua: con la tua, finiscono nei vostri ricordi.`
          : `La vede subito ${partnerName}. Quando ci siete tutti e due, finisce nei vostri ricordi.`}
      </Text>
      {p ? (
        <>
          <Preview prepared={p} onChange={draft.clear} busy={busy} />
          <View style={m.fields}>
            <Field
              label="Due parole (facoltativo)"
              value={caption}
              onChangeText={(v) => {
                setCaption(v);
                setHint('');
              }}
              placeholder="Es. Il tramonto dal treno."
              maxLength={MEDIA.caption}
              editable={!busy}
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
            />
          </View>
          <Problem code={draft.problem} />
          <Hint text={hint} />
          <PrimaryButton
            label={`Condividi con ${partnerName}`}
            onPress={send}
            busy={busy}
            busyLabel={sendingLabel(sending.progress)}
            style={{ marginTop: 18 }}
          />
          {busy ? (
            <Text style={m.note}>Puoi chiudere: l'invio si ferma e non resta nulla.</Text>
          ) : null}
        </>
      ) : (
        <>
          <SourceChoice video={false} preparing={draft.preparing} onChoose={draft.choose} />
          <Problem code={draft.problem} />
        </>
      )}
    </Sheet>
  );
}

// ── Aggiungi un ricordo ────────────────────────────────────────────────────

function ProjectChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => [m.chip, on && m.chipOn, pressed && !on && { opacity: 0.8 }]}
    >
      <Text style={[m.chipText, on && { color: colors.cream }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function MemorySheet({
  open,
  onClose,
  projects,
  projectId,
  today,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  projects: Pick<LifeProjectDTO, 'id' | 'title'>[];
  /** Opened from a project: the memory goes with it (it can still be changed). */
  projectId: string | null;
  today: string;
  onDone: (message: string) => void;
}) {
  const draft = useMediaDraft(true);
  const add = useAddMemory();
  const sending = useSending();
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [dayText, setDayText] = useState('');
  const [project, setProject] = useState<string | null>(null);
  const [hint, setHint] = useState('');
  const busy = add.isPending;
  // A project deleted since (by the partner, or from another screen) is never
  // sent: the server would refuse the memory once the file is uploaded.
  const chosen = project !== null && projects.some((p) => p.id === project) ? project : null;

  // Each time the sheet opens: today's date and the project it was opened from.
  useEffect(() => {
    if (!open) return;
    setDayText(toDateInput(today));
    setProject(projectId);
  }, [open, today, projectId]);

  const reset = () => {
    draft.clear();
    sending.forget();
    setTitle('');
    setPlace('');
    setHint('');
  };

  const close = () => {
    if (busy) sending.stop();
    else reset();
    onClose();
  };

  const send = () => {
    const p = draft.prepared;
    if (!p || busy) return;
    const form = memoryForm(title, place, dayText, today);
    if (!form.ok) return setHint(form.error);
    setHint('');
    const { job, controller } = sending.start('memory', p);
    const video = p.kind === 'VIDEO';
    add.mutate(
      {
        job,
        ...form.value,
        projectId: chosen,
        onProgress: sending.setProgress,
        signal: controller.signal,
      },
      {
        onSuccess: () => {
          reset();
          onDone(video ? 'Video aggiunto ai vostri ricordi.' : 'Foto aggiunta ai vostri ricordi.');
        },
        onError: (e) => {
          if (controller.signal.aborted) return reset();
          sending.setProgress(null);
          setHint(messageFor(codeOf(e)));
        },
      },
    );
  };

  const p = draft.prepared;
  return (
    <Sheet open={open} onClose={close} title="Un nuovo ricordo">
      <Text style={sheet.sub}>Lo vedete tutti e due, nei vostri ricordi.</Text>
      {p ? (
        <>
          <Preview prepared={p} onChange={draft.clear} busy={busy} />
          <View style={m.fields}>
            <Field
              label="Titolo"
              value={title}
              onChangeText={(v) => {
                setTitle(v);
                setHint('');
              }}
              placeholder="Es. La prima casa"
              maxLength={MEDIA.title}
              editable={!busy}
            />
            <Field
              label="Luogo (facoltativo)"
              value={place}
              onChangeText={(v) => {
                setPlace(v);
                setHint('');
              }}
              placeholder="Es. Firenze"
              maxLength={MEDIA.place}
              editable={!busy}
            />
            <Field
              label="Data"
              value={dayText}
              onChangeText={(v) => {
                setDayText(v);
                setHint('');
              }}
              placeholder="Es. 14/02/2024"
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              editable={!busy}
            />
          </View>
          {projects.length > 0 ? (
            <>
              <Text style={m.label}>Un progetto (facoltativo)</Text>
              <View style={m.chips}>
                <ProjectChip
                  label="Nessuno"
                  on={chosen === null}
                  onPress={() => !busy && setProject(null)}
                />
                {projects.map((pr) => (
                  <ProjectChip
                    key={pr.id}
                    label={pr.title}
                    on={chosen === pr.id}
                    onPress={() => !busy && setProject(pr.id)}
                  />
                ))}
              </View>
            </>
          ) : null}
          <Problem code={draft.problem} />
          <Hint text={hint} />
          <PrimaryButton
            label="Salva il ricordo"
            onPress={send}
            busy={busy}
            busyLabel={sendingLabel(sending.progress)}
            style={{ marginTop: 18 }}
          />
          {busy ? (
            <Text style={m.note}>Puoi chiudere: l'invio si ferma e non resta nulla.</Text>
          ) : null}
        </>
      ) : (
        <>
          <SourceChoice video preparing={draft.preparing} onChoose={draft.choose} />
          <Problem code={draft.problem} />
        </>
      )}
    </Sheet>
  );
}

// ── Modifica un ricordo ────────────────────────────────────────────────────

export function EditMemorySheet({
  memory,
  onClose,
  projects,
  today,
  onDone,
}: {
  /** The memory being edited (the sheet is open while it is set). */
  memory: MemoryDTO | null;
  onClose: () => void;
  projects: Pick<LifeProjectDTO, 'id' | 'title'>[];
  today: string;
  onDone: (memory: MemoryDTO) => void;
}) {
  const update = useUpdateMemory();
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [dayText, setDayText] = useState('');
  const [project, setProject] = useState<string | null>(null);
  const [hint, setHint] = useState('');
  const open = memory !== null;
  const id = memory?.id ?? null;

  // Filled once per opening, from the memory as it is now.
  useEffect(() => {
    if (!memory) return;
    setTitle(memory.title ?? '');
    setPlace(memory.place ?? '');
    setDayText(toDateInput(memory.day));
    setProject(memory.projectId);
    setHint('');
    // Only when another memory (or none) is being edited: not on each refresh.
  }, [id]);

  // A known project, or none: a project deleted since then is not offered.
  const choices = projects.some((p) => p.id === project) ? project : null;

  const save = () => {
    if (!memory || update.isPending) return;
    const form = memoryForm(title, place, dayText, today);
    if (!form.ok) return setHint(form.error);
    setHint('');
    update.mutate(
      {
        id: memory.id,
        // The project goes only when the person changed it, and as the chips show
        // it: a project deleted since then is never sent back.
        patch: { ...form.value, ...(project !== memory.projectId ? { projectId: choices } : {}) },
      },
      {
        onSuccess: (saved) => onDone(saved),
        onError: (e) => setHint(messageFor(codeOf(e))),
      },
    );
  };

  return (
    <Sheet open={open} onClose={onClose} title="Modifica il ricordo">
      <View style={m.fields}>
        <Field
          label="Titolo"
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            setHint('');
          }}
          maxLength={MEDIA.title}
        />
        <Field
          label="Luogo (facoltativo)"
          value={place}
          onChangeText={(v) => {
            setPlace(v);
            setHint('');
          }}
          placeholder="Es. Firenze"
          maxLength={MEDIA.place}
        />
        <Field
          label="Data"
          value={dayText}
          onChangeText={(v) => {
            setDayText(v);
            setHint('');
          }}
          placeholder="Es. 14/02/2024"
          keyboardType="numbers-and-punctuation"
          maxLength={10}
        />
      </View>
      {projects.length > 0 ? (
        <>
          <Text style={m.label}>Un progetto (facoltativo)</Text>
          <View style={m.chips}>
            <ProjectChip label="Nessuno" on={choices === null} onPress={() => setProject(null)} />
            {projects.map((pr) => (
              <ProjectChip
                key={pr.id}
                label={pr.title}
                on={choices === pr.id}
                onPress={() => setProject(pr.id)}
              />
            ))}
          </View>
        </>
      ) : null}
      <Hint text={hint} />
      <PrimaryButton
        label="Salva"
        onPress={save}
        busy={update.isPending}
        style={{ marginTop: 18 }}
      />
    </Sheet>
  );
}

const m = StyleSheet.create({
  sources: { marginTop: 16, gap: 10 },
  source: {
    minHeight: 64,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sourceIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(233,195,192,.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.ink },
  sourceLine: {
    marginTop: 1,
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.soft,
  },
  preparing: {
    marginTop: 16,
    minHeight: 138,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  preparingText: { fontFamily: 'Nunito_700Bold', fontSize: 14, color: colors.soft },
  preview: { marginTop: 16, alignItems: 'center' },
  previewPlay: { position: 'absolute', left: 0, right: 0, bottom: 12, alignItems: 'center' },
  fields: { marginTop: 10, gap: 14 },
  label: { marginTop: 16, fontFamily: 'Nunito_700Bold', fontSize: 14, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: {
    minHeight: 44,
    maxWidth: '100%',
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    backgroundColor: colors.white,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.bordeaux, borderColor: colors.bordeaux },
  chipText: { fontFamily: 'Nunito_700Bold', fontSize: 14, color: colors.bordeaux },
  hint: {
    marginTop: 12,
    fontFamily: 'Nunito_700Bold',
    fontSize: 14,
    lineHeight: 20,
    color: colors.bordeaux,
  },
  note: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.soft,
  },
});
