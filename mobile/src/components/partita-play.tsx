// Ma part d'une partie : je choisis, j'écris ou je dessine à mon rythme, je
// relis, puis je scelle. Rien ne part avant le sceau, et tout reste sur le
// téléphone jusque-là : fermer le jeu ne perd rien.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PartitaDTO } from '../api/types';
import { tick } from '../lib/haptics';
import {
  canSeal,
  clock,
  lineMax,
  nextRound,
  roundHint,
  roundLabel,
  roundTitle,
  type PartDraft,
} from '../lib/partita';
import { colors } from '../theme/colors';
import { Dot } from './domanda';
import { DrawingPad } from './drawing';
import { ArrowCounterClockwise, CaretLeft, MaskHappy, PencilSimple, Trash } from './icons';
import { ChoiceRow, FadeIn, GameFrame, Option, partitaText as t, type Names } from './partita';
import { ConfirmSheet } from './sheet';
import { TimerPill, useTimer } from './timer';
import { PrimaryButton, TextButton } from './ui';

export interface PlayProps {
  p: PartitaDTO;
  names: Names;
  draft: PartDraft;
  onDraft: (patch: Partial<PartDraft>) => void;
  /** Settles once sealed; rejects when it could not leave (`notice` says why). */
  onSeal: () => Promise<void>;
  sealing: boolean;
  notice: ReactNode;
  onClose: () => void;
}

export function Play(props: PlayProps) {
  if (props.p.kind === 'choices') return <PlayChoices {...props} />;
  if (props.p.kind === 'drawing') return <PlayDrawing {...props} />;
  return <PlayLines {...props} />;
}

/** What sealing does, said before it is done. */
function sealText(p: PartitaDTO, partner: string): string {
  return p.partnerSealed
    ? `Da qui non si cambia più. ${partner} ha già giocato: si apre tutto insieme, subito.`
    : `Da qui non si cambia più. Si apre tutto insieme, quando avrà giocato anche ${partner}.`;
}

// ── One choice per round ───────────────────────────────────────────────────

/** The choice stays on screen this long before the next question comes. */
const PICK_MS = 260;

function PlayChoices({ p, names, draft, onDraft, onSeal, sealing, notice, onClose }: PlayProps) {
  const total = p.rounds.length;
  const [round, setRound] = useState(() => nextRound(draft));
  const next = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(next.current), []);

  const pick = (choice: number) => {
    const choices = draft.choices.map((c, i) => (i === round ? choice : c));
    tick();
    onDraft({ choices });
    clearTimeout(next.current);
    next.current = setTimeout(() => setRound(nextRound({ ...draft, choices })), PICK_MS);
  };
  const goTo = (r: number) => {
    clearTimeout(next.current);
    setRound(r);
  };

  if (round >= total)
    return (
      <GameFrame
        label={p.name}
        progress={1}
        onClose={onClose}
        footer={
          <PrimaryButton
            label="Sigilla la mia parte"
            busy={sealing}
            onPress={() => void onSeal().catch(() => undefined)}
          />
        }
      >
        {notice}
        <FadeIn>
          <Text accessibilityRole="header" style={t.h1}>
            Sigilliamo le tue scelte?
          </Text>
          <Text style={t.lead}>{sealText(p, names.partner)}</Text>
          <View style={{ marginTop: 12 }}>
            {p.rounds.map((r, i) => {
              const answer = r.opts![draft.choices[i]!]!;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`${i + 1}. ${answer}. Tocca per cambiare`}
                  disabled={sealing}
                  onPress={() => goTo(i)}
                  style={({ pressed }) => pressed && { opacity: 0.6 }}
                >
                  <ChoiceRow question={roundTitle(p, i)} answer={answer}>
                    <PencilSimple size={18} color={colors.soft} />
                  </ChoiceRow>
                </Pressable>
              );
            })}
          </View>
        </FadeIn>
      </GameFrame>
    );

  const r = p.rounds[round]!;
  return (
    <GameFrame label={roundLabel(p, round)} progress={round / total} onClose={onClose}>
      <FadeIn key={round}>
        {r.about ? (
          <View style={st.about}>
            <Dot
              letter={r.about === 'ME' ? names.me : names.partner}
              me={r.about === 'ME'}
              size={24}
            />
            <Text style={st.aboutText}>
              {r.about === 'ME' ? 'Su di te' : `Su ${names.partner}`}
            </Text>
          </View>
        ) : r.title ? (
          <Text style={t.over}>{r.title}</Text>
        ) : null}
        <Text accessibilityRole="header" style={t.question}>
          {r.text}
        </Text>
        <View style={{ marginTop: 6 }}>
          {r.opts!.map((o, i) =>
            r.opts!.length === 2 ? (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityState={{ selected: draft.choices[round] === i }}
                onPress={() => pick(i)}
                style={({ pressed }) => [
                  st.tile,
                  pressed && st.pressed,
                  draft.choices[round] === i && st.tileOn,
                ]}
              >
                <Text style={st.tileText}>{o}</Text>
              </Pressable>
            ) : (
              <Option
                key={i}
                mark={'ABCDE'[i]!}
                text={o}
                on={draft.choices[round] === i}
                onPress={() => pick(i)}
              />
            ),
          )}
        </View>
        <Text style={t.hint}>{roundHint(p, round, names.partner)}</Text>
      </FadeIn>
      {round > 0 ? (
        <TextButton
          label="Torna indietro"
          icon={CaretLeft}
          onPress={() => goTo(round - 1)}
          style={{ marginTop: 12, alignSelf: 'flex-start', paddingHorizontal: 8 }}
        />
      ) : null}
    </GameFrame>
  );
}

// ── Words, sentences, wishes ───────────────────────────────────────────────

const LABELS: Partial<Record<PartitaDTO['kind'], string[]>> = {
  text: ['Il tuo complimento'],
  words: ['Prima parola', 'Seconda parola', 'Terza parola'],
  lie: ['Prima frase', 'Seconda frase', 'Terza frase'],
  wishes: ['Primo desiderio', 'Secondo desiderio', 'Terzo desiderio'],
};

function note(p: PartitaDTO, partner: string): string {
  switch (p.kind) {
    case 'words':
      return 'Vale anche una parola inventata, se è la vostra.';
    case 'lie':
      return `Segna la frase inventata: ${partner} proverà a trovarla.`;
    case 'wishes':
      return 'Scrivi solo quello che ti va davvero.';
    default:
      return 'Niente battute, solo verità.';
  }
}

function PlayLines({ p, names, draft, onDraft, onSeal, sealing, notice, onClose }: PlayProps) {
  const [confirm, setConfirm] = useState(false);
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const labels = LABELS[p.kind] ?? [];
  const max = lineMax(p.kind);
  const ready = canSeal(p, draft);
  const oneLine = p.kind === 'words';
  const write = (i: number, text: string) =>
    onDraft({ texts: draft.texts.map((x, j) => (j === i ? text : x)) });
  return (
    <GameFrame label={p.name} progress={ready ? 0.9 : 0.4} onClose={onClose}>
      {notice}
      <Text accessibilityRole="header" style={t.question}>
        {p.rounds[0]!.text}
      </Text>
      <View style={{ marginTop: 18, gap: 14 }}>
        {labels.map((label, i) => {
          const left = max - draft.texts[i]!.length;
          const isLie = draft.lie === i;
          return (
            <View key={label} style={[st.field, isLie && st.fieldLie]}>
              <TextInput
                ref={(el) => {
                  inputs.current[i] = el;
                }}
                value={draft.texts[i]}
                onChangeText={(text) => write(i, text)}
                placeholder={label}
                placeholderTextColor={colors.soft}
                accessibilityLabel={label}
                maxLength={max}
                multiline={!oneLine}
                textAlignVertical="top"
                returnKeyType={oneLine && i < 2 ? 'next' : 'done'}
                submitBehavior={oneLine && i < 2 ? 'submit' : 'blurAndSubmit'}
                onSubmitEditing={() => oneLine && inputs.current[i + 1]?.focus()}
                style={[
                  st.input,
                  p.kind === 'text' && { minHeight: 120 },
                  oneLine && { minHeight: 28 },
                ]}
              />
              {left <= 20 && !oneLine ? (
                <Text accessibilityLiveRegion="polite" style={st.left}>
                  {left === 1 ? 'Ancora 1 lettera' : `Ancora ${left} lettere`}
                </Text>
              ) : null}
              {p.kind === 'lie' ? (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isLie }}
                  accessibilityLabel={`${label}: è la bugia`}
                  onPress={() => {
                    tick();
                    onDraft({ lie: i });
                  }}
                  style={[st.lie, isLie && st.lieOn]}
                >
                  <MaskHappy size={18} color={isLie ? colors.cream : colors.bordeaux} />
                  <Text style={[st.lieText, isLie && { color: colors.cream }]}>
                    {isLie ? 'Questa è la bugia' : 'È la bugia'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>
      <Text style={t.hint}>{note(p, names.partner)}</Text>
      <PrimaryButton
        label="Sigilla la mia parte"
        disabled={!ready}
        onPress={() => setConfirm(true)}
        style={{ marginTop: 20 }}
      />
      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Sigilliamo la tua parte?"
        text={sealText(p, names.partner)}
        confirm="Sigilla la mia parte"
        cancel="Rileggo ancora"
        busy={sealing}
        onConfirm={() => void onSeal().catch(() => setConfirm(false))}
      />
    </GameFrame>
  );
}

// ── The drawing ────────────────────────────────────────────────────────────

const DRAW_SECONDS = 120;

function PlayDrawing({ p, names, draft, onDraft, onSeal, sealing, notice, onClose }: PlayProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // As large as the page allows with everything else on screen, so that nothing scrolls.
  const size = Math.max(
    240,
    Math.min(Math.min(width, 640) - 40, height - insets.top - insets.bottom - 344),
  );
  const [pen, setPen] = useState(false);
  const [full, setFull] = useState(false);
  const [confirm, setConfirm] = useState(false);
  /** The sheet as it was before « Ricomincia », to take that back too. */
  const [torn, setTorn] = useState<number[][] | null>(null);
  const timer = useTimer(DRAW_SECONDS);
  const strokes = draft.drawing;
  const empty = !strokes.length;

  return (
    <GameFrame
      label={p.name}
      progress={empty ? 0.2 : 0.7}
      onClose={onClose}
      scroll={!pen}
      footer={
        <PrimaryButton
          label="Sigilla il ritratto"
          disabled={empty}
          onPress={() => setConfirm(true)}
        />
      }
    >
      {notice}
      <Text accessibilityRole="header" style={[t.question, { fontSize: 26, lineHeight: 30 }]}>
        {p.rounds[0]!.text}
      </Text>
      <View style={st.drawHead}>
        <TimerPill
          text={
            timer.over
              ? 'Tempo scaduto. Un ultimo tocco, se serve'
              : timer.running
                ? clock(timer.left)
                : 'Due minuti, dal primo tratto'
          }
        />
      </View>
      <DrawingPad
        strokes={strokes}
        size={size}
        onChange={(drawing) => {
          setTorn(null);
          onDraft({ drawing });
        }}
        onPen={(down) => {
          setPen(down);
          if (down && !timer.running && !timer.over) timer.start();
        }}
        onFull={() => setFull(true)}
      />
      {full ? (
        <Text accessibilityLiveRegion="polite" style={[t.hint, { textAlign: 'center' }]}>
          Il foglio è pieno: togli un tratto, oppure sigilla così.
        </Text>
      ) : null}
      <View style={st.tools}>
        <TextButton
          label={torn ? 'Riprendi il foglio' : "Togli l'ultimo tratto"}
          icon={ArrowCounterClockwise}
          onPress={() => {
            setFull(false);
            if (torn) {
              onDraft({ drawing: torn });
              setTorn(null);
            } else onDraft({ drawing: strokes.slice(0, -1) });
          }}
          style={!torn && empty ? { opacity: 0.4 } : null}
        />
        <TextButton
          label="Ricomincia"
          icon={Trash}
          onPress={() => {
            if (empty) return;
            setFull(false);
            setTorn(strokes);
            onDraft({ drawing: [] });
          }}
          style={empty ? { opacity: 0.4 } : null}
        />
      </View>
      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Sigilliamo il ritratto?"
        text={sealText(p, names.partner)}
        confirm="Sigilla il ritratto"
        cancel="Ancora un tocco"
        busy={sealing}
        onConfirm={() => void onSeal().catch(() => setConfirm(false))}
      />
    </GameFrame>
  );
}

const st = StyleSheet.create({
  about: { marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  aboutText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.ink },
  tile: {
    marginTop: 12,
    minHeight: 116,
    padding: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.5)',
    backgroundColor: colors.white,
  },
  pressed: { backgroundColor: 'rgba(196,102,59,.08)' },
  tileOn: { borderColor: colors.terracottaText, backgroundColor: 'rgba(196,102,59,.08)' },
  tileText: {
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 27,
    lineHeight: 32,
    color: colors.ink,
  },
  field: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.creamWarm,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.5)',
  },
  fieldLie: { borderColor: colors.bordeaux },
  input: {
    minHeight: 52,
    padding: 0,
    fontFamily: 'Nunito_400Regular',
    fontSize: 17,
    lineHeight: 24,
    color: colors.ink,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  left: { marginTop: 6, fontFamily: 'Nunito_700Bold', fontSize: 12, color: colors.soft },
  lie: {
    marginTop: 8,
    alignSelf: 'flex-start',
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(110,36,52,.35)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lieOn: { backgroundColor: colors.bordeaux, borderColor: colors.bordeaux },
  lieText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.bordeaux },
  drawHead: { marginVertical: 12, alignItems: 'center' },
  tools: { marginTop: 6, flexDirection: 'row', justifyContent: 'center' },
});
