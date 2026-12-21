// Il tuo giardino segreto (maquette Noi, « giardino aperto ») : des notes pour
// soi seul, que le partenaire ne voit jamais. Il s'ouvre après Face ID ou le
// code, se referme dès que l'app n'est plus au premier plan, et rien n'en
// reste en mémoire une fois fermé (le contenu n'existe que pendant l'ouverture).
import { useEffect, useRef, useState } from 'react';
import {
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../api/client';
import { useAddGardenNote, useDeleteGardenNote, useGarden } from '../api/memory-hooks';
import type { GardenNoteDTO } from '../api/types';
import { messageFor } from '../lib/errors.it';
import { GARDEN_MAX, gardenNote, noteWhen } from '../lib/ricordi';
import { colors } from '../theme/colors';
import { LockSimple, Plus, Trash } from './icons';
import { useToast } from './inizio';
import { Notice, TextButton } from './ui';

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'UNKNOWN');

export function GardenModal({
  open,
  partnerName,
  onLock,
}: {
  open: boolean;
  partnerName: string;
  /** Closes the garden; `quiet` when the app left the screen (no toast then). */
  onLock: (quiet: boolean) => void;
}) {
  return (
    <Modal
      visible={open}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => onLock(false)}
    >
      {/* On a tablet, the garden keeps a phone's width, in the middle. */}
      <View style={g.page}>
        {open ? <Garden partnerName={partnerName} onLock={onLock} /> : null}
      </View>
    </Modal>
  );
}

function Garden({
  partnerName,
  onLock,
}: {
  partnerName: string;
  onLock: (quiet: boolean) => void;
}) {
  const insets = useSafeAreaInsets();
  const notes = useGarden(true);
  const add = useAddGardenNote();
  const del = useDeleteGardenNote();
  // The note bar sits at the bottom: the toast shows just above it.
  const [barHeight, setBarHeight] = useState(0);
  const toast = useToast({ bottom: barHeight });
  const [draft, setDraft] = useState('');
  const [hint, setHint] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const lockRef = useRef(onLock);
  useEffect(() => {
    lockRef.current = onLock;
  });

  // Away from the screen (app switcher, another app, a call): closed at once,
  // so the notes are never in the phone's snapshot of the app. Opened while
  // the app was already away (it opens just after the unlock, Android keeps
  // timers running): no change will come, so it closes right here.
  useEffect(() => {
    if (AppState.currentState === 'background') lockRef.current(true);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') lockRef.current(true);
    });
    return () => sub.remove();
  }, []);

  const typed = gardenNote(draft);
  const ready = typed.ok && typed.value !== null && !add.isPending;

  const save = () => {
    const r = gardenNote(draft);
    if (!r.ok) return setHint(r.error);
    if (!r.value || add.isPending) return;
    setHint('');
    add.mutate(r.value, {
      onSuccess: () => {
        setDraft('');
        toast.show('Salvata nel tuo giardino.');
      },
      onError: (e) => setHint(messageFor(codeOf(e))),
    });
  };

  const remove = (id: string) =>
    del.mutate(id, {
      onSuccess: () => {
        setAsking(null);
        toast.show('Nota eliminata.');
      },
      onError: (e) => {
        setAsking(null);
        toast.show(messageFor(codeOf(e)));
      },
    });

  const now = new Date();
  const list = notes.data ?? [];
  let body: React.ReactNode;
  if (notes.data) {
    body =
      list.length === 0 ? (
        <Text style={g.empty}>
          Ancora nessuna nota. Quello che scrivi qui resta solo tuo, finché vuoi.
        </Text>
      ) : (
        list.map((n) => (
          <Note
            key={n.id}
            note={n}
            when={noteWhen(n.createdAt, now)}
            asking={asking === n.id}
            busy={del.isPending && del.variables === n.id}
            onAsk={() => setAsking(n.id)}
            onCancel={() => setAsking(null)}
            onDelete={() => remove(n.id)}
          />
        ))
      );
  } else if (notes.error) {
    body = (
      <Notice
        text={messageFor(codeOf(notes.error))}
        action="Riprova"
        onAction={() => void notes.refetch()}
      />
    );
  } else {
    body = [0, 1, 2].map((i) => <View key={i} style={[g.note, g.ghost]} />);
  }

  return (
    <View style={[g.screen, { paddingTop: insets.top + 8 }]}>
      <View style={g.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Il giardino si chiude: per riaprirlo serve di nuovo lo sblocco."
          onPress={() => onLock(false)}
          style={({ pressed }) => [
            g.lockBtn,
            pressed && { backgroundColor: 'rgba(110,36,52,.06)' },
          ]}
        >
          <LockSimple size={18} color={colors.bordeaux} />
          <Text style={g.lockText}>Chiudi a chiave</Text>
        </Pressable>
        <View style={g.pill}>
          <Text style={g.pillText}>Solo per te</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={g.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={g.h1} accessibilityRole="header">
            Il tuo giardino
          </Text>
          <Text style={g.lead}>
            Idee, regali, parole da tenere per il momento giusto. {partnerName} non lo vede, e non
            sa quando scrivi.
          </Text>
          <View style={g.list}>{body}</View>
        </ScrollView>

        {hint ? (
          <Text accessibilityRole="alert" style={g.hint}>
            {hint}
          </Text>
        ) : null}
        <View
          style={[g.bar, { paddingBottom: insets.bottom + 10 }]}
          onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
        >
          <TextInput
            value={draft}
            onChangeText={(v) => {
              setDraft(v);
              setHint('');
            }}
            placeholder="Scrivi una nota per te…"
            placeholderTextColor={colors.soft}
            accessibilityLabel="Nuova nota"
            maxLength={GARDEN_MAX}
            multiline
            submitBehavior="blurAndSubmit"
            returnKeyType="done"
            onSubmitEditing={save}
            style={g.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Salva la nota"
            accessibilityState={{ disabled: !ready, busy: add.isPending }}
            disabled={!ready}
            onPress={save}
            style={({ pressed }) => [
              g.send,
              !ready && { opacity: 0.4 },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Plus size={20} color={colors.cream} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      {toast.node}
    </View>
  );
}

function Note({
  note,
  when,
  asking,
  busy,
  onAsk,
  onCancel,
  onDelete,
}: {
  note: GardenNoteDTO;
  when: string;
  asking: boolean;
  busy: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={g.note}>
      <Text style={g.noteText}>{note.text}</Text>
      <View style={g.noteFoot}>
        <Text style={g.noteDate}>{when}</Text>
        {asking ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Elimina la nota"
            onPress={onAsk}
            style={({ pressed }) => [
              g.trash,
              pressed && { backgroundColor: 'rgba(110,36,52,.06)' },
            ]}
          >
            <Trash size={18} color={colors.soft} />
          </Pressable>
        )}
      </View>
      {asking ? (
        <View style={g.confirm}>
          <Text style={g.confirmText}>Eliminare questa nota? Non si potrà recuperare.</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ busy }}
              disabled={busy}
              onPress={onDelete}
              style={({ pressed }) => [g.confirmYes, pressed && { opacity: 0.88 }]}
            >
              <Text style={g.confirmYesText}>{busy ? 'Un attimo…' : 'Elimina'}</Text>
            </Pressable>
            <TextButton label="Annulla" onPress={onCancel} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const g = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', backgroundColor: colors.cream },
  screen: { flex: 1, width: '100%', maxWidth: 640, backgroundColor: colors.cream },
  top: {
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lockBtn: {
    height: 48,
    paddingLeft: 8,
    paddingRight: 14,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lockText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
  pill: {
    marginRight: 8,
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(126,143,110,.17)',
    justifyContent: 'center',
  },
  pillText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 12, color: colors.ink },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 },
  h1: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 34,
    lineHeight: 37,
    color: colors.bordeaux,
  },
  lead: {
    marginTop: 8,
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    lineHeight: 22,
    color: colors.soft,
  },
  list: { marginTop: 18, gap: 10 },
  empty: {
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    lineHeight: 22,
    color: colors.soft,
  },
  note: {
    paddingTop: 14,
    paddingBottom: 6,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  ghost: { height: 92, backgroundColor: 'rgba(255,255,255,.6)' },
  noteText: { fontFamily: 'Nunito_400Regular', fontSize: 15, lineHeight: 22, color: colors.ink },
  noteFoot: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  noteDate: { fontFamily: 'Nunito_700Bold', fontSize: 12, color: colors.soft },
  trash: {
    width: 44,
    height: 44,
    marginRight: -12,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirm: {
    marginTop: 6,
    marginBottom: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.creamWarm,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
  },
  confirmText: { fontFamily: 'Nunito_700Bold', fontSize: 14, lineHeight: 20, color: colors.ink },
  confirmYes: {
    height: 48,
    paddingHorizontal: 22,
    borderRadius: 24,
    backgroundColor: colors.bordeaux,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmYesText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.cream },
  hint: {
    paddingHorizontal: 20,
    paddingBottom: 6,
    fontFamily: 'Nunito_700Bold',
    fontSize: 14,
    lineHeight: 20,
    color: colors.bordeaux,
  },
  bar: {
    paddingTop: 10,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(201,168,106,.3)',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    maxHeight: 120,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 13,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    backgroundColor: colors.creamWarm,
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    lineHeight: 20,
    color: colors.ink,
  },
  send: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
