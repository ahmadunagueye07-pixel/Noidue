// Les pièces de la question du soir : la page où l'on écrit, les réponses
// scellées, et l'ouverture à deux. Ce qui se dit est dans lib/sealed.ts et
// lib/rituale.ts, ce qui s'ouvre et quand dans lib/svelare.ts.
import { useRef, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';
import type { ReactionKind, ReactionsDTO } from '../api/types';
import type { Weave } from '../lib/filo';
import { nextReaction, partnerReactionLine, REACTIONS } from '../lib/reactions';
import type { VeilModel } from '../lib/sealed';
import { OPENS_MS, REVEAL } from '../lib/svelare';
import { revealing } from '../state/fili';
import { colors, TOUCH } from '../theme/colors';
import { type } from '../theme/type';
import { Avatar } from './avatar';
import { Cuore, cuoreHeight } from './filo';
import { Feather, HandHeart, Heart, LockSimple, Quotes, Smiley } from './icons';
import { useArrival, useReducedMotion } from './motion';
import { Press } from './press';
import { ConfirmSheet } from './sheet';

const CARD = {
  borderRadius: 20,
  backgroundColor: colors.white,
  borderWidth: 1,
  borderColor: 'rgba(201,168,106,.35)',
  shadowColor: colors.ink,
  shadowOpacity: 0.05,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 4 },
  elevation: 1,
} as const;

/** Comes in its turn (motion.ts); nothing in it takes a touch before it is there. */
export function Arrives({
  delay,
  rise,
  duration,
  style,
  children,
}: {
  delay: number | null;
  rise?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const come = useArrival(delay, {
    ...(rise === undefined ? {} : { rise }),
    ...(duration === undefined ? {} : { duration }),
  });
  return (
    <Animated.View pointerEvents={come.here ? 'auto' : 'none'} style={[style, come.style]}>
      {children}
    </Animated.View>
  );
}

// ── Avant le soir ──────────────────────────────────────────────────────────

export function NotYet({ title, line }: { title: string; line: string }) {
  return (
    <View style={styles.notYet}>
      <View style={styles.arch}>
        <Feather size={30} color={colors.bordeaux} />
      </View>
      <View style={styles.ground} />
      <Text accessibilityRole="header" style={styles.bigTitle}>
        {title}
      </Text>
      <Text style={styles.under}>{line}</Text>
    </View>
  );
}

// ── Écrire ─────────────────────────────────────────────────────────────────

/**
 * `fills`: while I write, it takes the room left between the question and the
 * button. The text is then out of the count: a long answer scrolls in its box,
 * and the button stays in sight.
 */
export function AnswerField({
  ref,
  focused,
  fills,
  ...input
}: {
  ref: Ref<ComponentRef<typeof TextInput>>;
  focused: boolean;
  fills: boolean;
} & TextInputProps) {
  return (
    <View style={[styles.field, focused && styles.fieldFocus, fills && styles.fieldFills]}>
      <View style={fills ? styles.within : styles.grows}>
        <TextInput
          ref={ref}
          placeholder="La tua risposta…"
          placeholderTextColor={colors.soft}
          accessibilityLabel="La tua risposta"
          multiline
          maxLength={5000}
          textAlignVertical="top"
          {...input}
          style={[styles.input, fills && styles.inputFills]}
        />
      </View>
    </View>
  );
}

export function ConfirmSeal({
  open,
  text,
  onCancel,
  onConfirm,
  busy,
}: {
  open: boolean;
  text: string;
  onCancel: () => void;
  onConfirm: () => void;
  busy: boolean;
}) {
  return (
    <ConfirmSheet
      open={open}
      onClose={onCancel}
      title="Sigilliamo la risposta?"
      text={text}
      confirm="Sigilla la mia risposta"
      cancel="Rileggo ancora"
      busy={busy}
      onConfirm={onConfirm}
    />
  );
}

// ── Sigillata ──────────────────────────────────────────────────────────────

/** The heart that my thread has just crossed, and what happens next. */
export function SealedHead({
  weave,
  title,
  line,
}: {
  weave: Weave | undefined;
  title: string;
  line: string;
}) {
  return (
    <View style={{ marginTop: 14 }}>
      <WovenHeart weave={weave} width={SEALED_HEART} />
      <Text accessibilityRole="header" style={styles.bigTitle}>
        {title}
      </Text>
      <Text style={styles.under}>{line}</Text>
    </View>
  );
}

/** Its height is kept from the start: what is under it never jumps. */
function WovenHeart({ weave, width }: { weave: Weave | undefined; width: number }) {
  return (
    <View style={{ height: Math.ceil(cuoreHeight(width)), alignItems: 'center' }}>
      {weave ? <Cuore weave={weave} width={width} live /> : null}
    </View>
  );
}

const SEALED_HEART = 148;
const REVEAL_HEART = 132;

/** The question once more, above what was written about it. */
export function Asked({ question }: { question: string }) {
  return <Text style={styles.asked}>{question}</Text>;
}

/** My answer, sealed: only I can read it. */
export function MySealedAnswer({ me, text }: { me: string; text: string }) {
  return (
    <View style={[CARD, styles.card]}>
      <View style={styles.cardHead}>
        <Avatar name={me} who="me" />
        <Text style={[styles.name, { flex: 1 }]}>La tua risposta</Text>
        <LockSimple size={16} color={colors.bordeaux} />
        <Text style={styles.sealed}>Sigillata</Text>
      </View>
      <Text style={styles.answer}>{`«${text}»`}</Text>
    </View>
  );
}

/**
 * My partner's place. It is only given a model without the text (lib/sealed.ts),
 * and its height never changes with it: nothing shows through.
 */
export function SealedVeil({ partner, model }: { partner: string; model: VeilModel }) {
  return (
    <View style={[CARD, styles.card, !model.sealed && styles.kept]}>
      <View style={styles.cardHead}>
        <Avatar name={partner} who="partner" />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{model.title}</Text>
          {model.line ? <Text style={styles.veilLine}>{model.line}</Text> : null}
        </View>
      </View>
      {model.sealed ? (
        <View style={styles.veil}>
          <Stripes />
        </View>
      ) : null}
    </View>
  );
}

/** The stripes and the lock, over the whole of what holds them. */
function Stripes() {
  return (
    <>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <Pattern
            id="stripes"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <Rect width="10" height="20" fill="#F8EBE8" />
            <Rect x="10" width="10" height="20" fill="#FCF5F3" />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#stripes)" />
      </Svg>
      <View style={styles.lockPlace}>
        <View style={styles.lock}>
          <LockSimple size={18} color={colors.bordeaux} />
        </View>
      </View>
    </>
  );
}

// ── Aperte, insieme ────────────────────────────────────────────────────────

/**
 * The two answers, in their final places from the start: only what covers them
 * goes away. My partner's first, it is the one I do not know.
 */
export function RevealedAnswers({
  question,
  weave,
  me,
  mine,
  partner,
  theirs,
  reactions,
  onReact,
  children,
}: {
  question: string;
  weave: Weave | undefined;
  me: string;
  mine: string;
  partner: string;
  theirs: string;
  reactions: ReactionsDTO | undefined;
  onReact: (kind: ReactionKind | null) => void;
  /** What ends the evening. */
  children: ReactNode;
}) {
  const still = useReducedMotion();
  // Opened a moment ago, or read again: then all of it is simply there.
  const since = useRef(still ? null : revealing()).current;
  const at = (ms: number) => (since === null ? null : Math.max(0, ms - since));
  return (
    <>
      <Text accessibilityRole="header" style={styles.bigTitle}>
        {'I vostri fili\nsi incrociano'}
      </Text>
      <View style={{ marginTop: 12 }}>
        <WovenHeart weave={weave} width={REVEAL_HEART} />
      </View>
      <Asked question={question} />
      <AnswerCard name={partner} me={false} text={theirs} opens={at(REVEAL.theirs)} />
      <Arrives delay={at(REVEAL.after)} rise={0} duration={OPENS_MS}>
        <ReactionBar partner={partner} mine={reactions?.mine ?? null} onReact={onReact} />
      </Arrives>
      <Arrives delay={at(REVEAL.mine)} duration={OPENS_MS}>
        <AnswerCard name={me} me text={mine} />
        <ReactionNote
          line={partnerReactionLine(partner, reactions?.partner ?? null)}
          kind={reactions?.partner ?? null}
        />
      </Arrives>
      <Arrives delay={at(REVEAL.after)} duration={OPENS_MS}>
        {children}
      </Arrives>
    </>
  );
}

/** `opens`: the ms before its stripes go away; null: it is open. */
export function AnswerCard({
  name,
  me,
  text,
  opens = null,
}: {
  name: string;
  me: boolean;
  text: string;
  opens?: number | null;
}) {
  const { t, here } = useArrival(opens, { duration: OPENS_MS });
  return (
    <View style={[CARD, styles.card]}>
      <View style={styles.cardHead}>
        <Avatar name={name} who={me ? 'me' : 'partner'} />
        <Text style={styles.name}>{name}</Text>
      </View>
      <View>
        <Animated.Text style={[styles.answer, { opacity: t }]}>{`«${text}»`}</Animated.Text>
        {here ? null : (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.lifting,
              { opacity: t.interpolate({ inputRange: [0, 0.7], outputRange: [1, 0] }) },
            ]}
          >
            <Stripes />
          </Animated.View>
        )}
      </View>
    </View>
  );
}

const REACTION_ICON = { CUORE: Heart, ANCHIO: HandHeart, SORRISO: Smiley, GRAZIE: Quotes } as const;

/** « Marco ha reagito: Anch'io », under the answer it is about. */
export function ReactionNote({ line, kind }: { line: string | null; kind: ReactionKind | null }) {
  if (!line || !kind) return null;
  const I = REACTION_ICON[kind];
  return (
    <View style={styles.note} accessibilityLiveRegion="polite">
      <I size={16} color={colors.bordeaux} weight="fill" />
      <Text style={styles.noteText}>{line}</Text>
    </View>
  );
}

/** My reaction to the partner's answer: one of four, tap again to take it back. */
function ReactionBar({
  partner,
  mine,
  onReact,
}: {
  partner: string;
  mine: ReactionKind | null;
  onReact: (kind: ReactionKind | null) => void;
}) {
  return (
    <View style={styles.reactWrap}>
      <Text style={styles.reactLabel}>{`Rispondi a ${partner} con un gesto`}</Text>
      <View style={styles.reactRow}>
        {REACTIONS.map((r) => {
          const on = mine === r.kind;
          const I = REACTION_ICON[r.kind];
          return (
            <Press
              key={r.kind}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={on ? `${r.label}, scelta. Tocca per toglierla` : r.label}
              onPress={() => onReact(nextReaction(mine, r.kind))}
              style={[styles.reactChip, on && styles.reactChipOn]}
            >
              <I
                size={16}
                color={on ? colors.cream : colors.bordeaux}
                weight={on ? 'fill' : 'regular'}
              />
              <Text style={[styles.reactText, on && { color: colors.cream }]}>{r.label}</Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

const CARD_PAD = 16;

const styles = StyleSheet.create({
  notYet: { marginTop: 40, marginBottom: 12, alignItems: 'center' },
  arch: {
    width: 92,
    height: 66,
    borderTopLeftRadius: 46,
    borderTopRightRadius: 46,
    backgroundColor: colors.rose,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 12,
  },
  ground: { width: 180, height: 1, backgroundColor: 'rgba(201,168,106,.6)' },
  bigTitle: { ...type.page, marginTop: 14, textAlign: 'center', color: colors.bordeaux },
  under: { ...type.body, marginTop: 8, textAlign: 'center', color: colors.inkSoft },
  field: {
    marginTop: 16,
    minHeight: 140,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: 'rgba(201,168,106,.55)',
  },
  fieldFocus: { borderColor: colors.terracotta },
  fieldFills: { minHeight: 72, flexGrow: 1 },
  grows: { flexGrow: 1 },
  within: { position: 'absolute', top: 14, left: 16, right: 16, bottom: 14 },
  input: {
    ...type.lead,
    flexGrow: 1,
    padding: 0,
    color: colors.ink,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  inputFills: { flexShrink: 1, flexBasis: 0 },
  asked: { ...type.quoteBig, marginTop: 20, textAlign: 'center', color: colors.ink },
  card: { marginTop: 14, padding: CARD_PAD },
  // Nothing in it yet: a place kept, without weight nor reproach.
  kept: {
    backgroundColor: 'transparent',
    borderStyle: 'dashed',
    borderColor: 'rgba(201,168,106,.8)',
    shadowOpacity: 0,
    elevation: 0,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { ...type.textBold, flexShrink: 1, color: colors.ink },
  sealed: { ...type.meta, color: colors.soft },
  veilLine: { ...type.text, color: colors.soft },
  answer: { ...type.quote, marginTop: 10, color: colors.ink },
  veil: { marginTop: 12, height: 76, borderRadius: 16, overflow: 'hidden' },
  // Over the words, from under the name to the edges of the card.
  lifting: {
    position: 'absolute',
    top: 6,
    left: -CARD_PAD,
    right: -CARD_PAD,
    bottom: -CARD_PAD,
    borderBottomLeftRadius: 19,
    borderBottomRightRadius: 19,
    overflow: 'hidden',
  },
  lockPlace: { height: '100%', maxHeight: 140, alignItems: 'center', justifyContent: 'center' },
  lock: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors.blush,
  },
  noteText: { ...type.smallStrong, flexShrink: 1, color: colors.bordeaux },
  reactWrap: { marginTop: 12 },
  reactLabel: { ...type.text, color: colors.soft },
  reactRow: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reactChip: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: TOUCH / 2,
    borderWidth: 1,
    borderColor: 'rgba(110,36,52,.3)',
    backgroundColor: colors.white,
  },
  reactChipOn: { backgroundColor: colors.bordeaux, borderColor: colors.bordeaux },
  reactText: { ...type.textBold, color: colors.bordeaux },
});
