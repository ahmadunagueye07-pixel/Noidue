// Composants de Domanda (maquette « La question du jour »).
import { useEffect, useRef } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';
import type { ReactionKind, ReactionsDTO } from '../api/types';
import type { Weave } from '../lib/filo';
import { nextReaction, partnerReactionLine, REACTIONS, reactionLabel } from '../lib/reactions';
import type { VeilModel } from '../lib/sealed';
import { colors } from '../theme/colors';
import { FaceImage, useProfilePhoto } from './avatar';
import { Cuore } from './filo';
import { Feather, HandHeart, Heart, LockSimple, Quotes, Smiley, X } from './icons';
import { useReducedMotion, useSheetAnimation } from './motion';
import { PrimaryButton, TextButton } from './ui';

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

/** My round or my partner's: the profile photo, or the initial. */
export function Dot({ letter, me, size = 28 }: { letter: string; me: boolean; size?: number }) {
  const photo = useProfilePhoto(me ? 'me' : 'partner');
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        backgroundColor: me ? colors.terracottaText : colors.bordeaux,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          fontFamily: 'CormorantGaramond_700Bold',
          fontSize: size * 0.54,
          color: colors.cream,
        }}
      >
        {(letter.charAt(0) || '·').toUpperCase()}
      </Text>
      <FaceImage photo={photo} />
    </View>
  );
}

export function QuestionHero({
  text,
  footer,
  weave,
}: {
  text: string;
  footer?: string;
  /** Once my answer is sealed: the week's heart, which my thread now crosses. */
  weave?: Weave | undefined;
}) {
  return (
    <View style={styles.hero}>
      {weave ? (
        <Cuore weave={weave} width={136} live />
      ) : (
        <>
          <View style={styles.heroArch}>
            <Feather size={22} color={colors.bordeaux} />
          </View>
          <View style={styles.heroLine} />
        </>
      )}
      <Text accessibilityRole="header" style={styles.heroText}>
        {text}
      </Text>
      {footer ? <Text style={styles.heroFooter}>{footer}</Text> : null}
    </View>
  );
}

/** Ma réponse, scellée : visible pour moi seulement. */
export function MySealedAnswer({ me, text }: { me: string; text: string }) {
  return (
    <View style={[CARD, styles.answerCard]}>
      <View style={styles.answerHead}>
        <Dot letter={me} me />
        <Text style={[styles.answerName, { flex: 1 }]}>La tua risposta</Text>
        <LockSimple size={16} color={colors.bordeaux} />
        <Text style={styles.sealed}>Sigillata</Text>
      </View>
      <Text style={styles.answerText}>{`«${text}»`}</Text>
    </View>
  );
}

/**
 * Le voile sur la réponse de l'autre. Il ne reçoit qu'un modèle sans texte
 * (voir lib/sealed.ts) : hauteur fixe, rien ne transparaît.
 */
export function SealedVeil({ partner, model }: { partner: string; model: VeilModel }) {
  return (
    <View style={[CARD, styles.answerCard]}>
      <View style={styles.answerHead}>
        <Dot letter={partner} me={false} />
        <Text style={[styles.answerName, { flex: 1 }]}>{partner}</Text>
        <Text style={styles.count}>{`${model.count} di 2 risposte`}</Text>
      </View>
      <View
        accessibilityLabel={`La risposta di ${partner} è sigillata`}
        style={[styles.veil, { height: model.height }]}
      >
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <Pattern
              id="stripes"
              width="20"
              height="20"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <Rect width="10" height="20" fill="rgba(233,195,192,.34)" />
              <Rect x="10" width="10" height="20" fill="rgba(233,195,192,.16)" />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#stripes)" />
        </Svg>
        <View style={styles.lock}>
          <LockSimple size={20} color={colors.gold} />
        </View>
      </View>
      <Text style={styles.lockText}>{model.lockText}</Text>
    </View>
  );
}

/** Les deux réponses s'ouvrent ensemble, en fondu de 400 ms, sous leurs deux fils. */
export function RevealedAnswers(props: {
  question: string;
  weave: Weave | undefined;
  me: string;
  mine: string;
  partner: string;
  theirs: string;
  reactions?: ReactionsDTO | undefined;
  onReact?: ((kind: ReactionKind | null) => void) | undefined;
}) {
  const o = useRef(new Animated.Value(0)).current;
  const reduce = useReducedMotion();
  useEffect(() => {
    Animated.timing(o, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, [o]);
  return (
    <Animated.View
      style={{
        opacity: o,
        transform: reduce
          ? []
          : [{ translateY: o.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
      }}
    >
      <Text style={styles.revealTitle}>I vostri fili si incrociano</Text>
      <View style={styles.revealHeart}>
        {props.weave ? <Cuore weave={props.weave} width={REVEAL_HEART} live /> : null}
      </View>
      <Text accessibilityRole="header" style={styles.revealQuestion}>
        {props.question}
      </Text>
      <AnswerCard name={props.me} me text={props.mine} />
      <ReactionNote partner={props.partner} kind={props.reactions?.partner ?? null} />
      <AnswerCard name={props.partner} me={false} text={props.theirs} />
      {props.onReact ? (
        <ReactionBar
          partner={props.partner}
          mine={props.reactions?.mine ?? null}
          onReact={props.onReact}
        />
      ) : null}
    </Animated.View>
  );
}

const REVEAL_HEART = 190;

const REACTION_ICON = { CUORE: Heart, ANCHIO: HandHeart, SORRISO: Smiley, GRAZIE: Quotes } as const;

/** « Marco ha reagito: Anch'io », under my answer. */
export function ReactionNote({ partner, kind }: { partner: string; kind: ReactionKind | null }) {
  const line = partnerReactionLine(partner, kind);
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
export function ReactionBar({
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
            <Pressable
              key={r.kind}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={on ? `${r.label}, scelta. Tocca per toglierla` : r.label}
              onPress={() => onReact(nextReaction(mine, r.kind))}
              style={({ pressed }) => [
                styles.reactChip,
                on && styles.reactChipOn,
                pressed && !on && { backgroundColor: 'rgba(196,102,59,.08)' },
              ]}
            >
              <I
                size={16}
                color={on ? colors.cream : colors.bordeaux}
                weight={on ? 'fill' : 'regular'}
              />
              <Text style={[styles.reactText, on && { color: colors.cream }]}>{r.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Both reactions of a past day, read only. */
export function PastReactions({
  me,
  partner,
  reactions,
}: {
  me: string;
  partner: string;
  reactions: ReactionsDTO | undefined;
}) {
  if (!reactions || (!reactions.mine && !reactions.partner)) return null;
  return (
    <View style={{ marginTop: 10, gap: 6 }}>
      {reactions.partner ? <ReactionNote partner={partner} kind={reactions.partner} /> : null}
      {reactions.mine ? (
        <View style={styles.note}>
          <Text style={styles.noteText}>{`${me}: «${reactionLabel(reactions.mine)}»`}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function AnswerCard({ name, me, text }: { name: string; me: boolean; text: string }) {
  return (
    <View style={[CARD, styles.answerCard, { marginTop: me ? 14 : 10 }]}>
      <View style={styles.answerHead}>
        <Dot letter={name} me={me} />
        <Text style={styles.answerName}>{name}</Text>
      </View>
      <Text style={[styles.answerText, { fontSize: 21 }]}>{`«${text}»`}</Text>
    </View>
  );
}

export function ConfirmSeal({
  open,
  onCancel,
  onConfirm,
  busy,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  busy: boolean;
}) {
  const insets = useSafeAreaInsets();
  const animation = useSheetAnimation();
  return (
    <Modal visible={open} transparent animationType={animation} onRequestClose={onCancel}>
      <Pressable
        style={styles.scrim}
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel="Chiudi"
      />
      <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.grabber} />
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle}>Sigilliamo la risposta?</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chiudi"
            onPress={onCancel}
            style={styles.close}
          >
            <X size={20} color={colors.soft} />
          </Pressable>
        </View>
        <Text style={styles.sheetSub}>
          Una volta salvata, resta sigillata: non potrai più modificarla.
        </Text>
        <PrimaryButton
          label="Sigilla la mia risposta"
          busy={busy}
          onPress={onConfirm}
          style={{ marginTop: 18 }}
        />
        <TextButton label="Rileggo ancora" onPress={onCancel} style={{ marginTop: 4 }} />
      </View>
    </Modal>
  );
}

export const domandaStyles = StyleSheet.create({
  card: CARD,
});

const styles = StyleSheet.create({
  hero: {
    marginTop: 16,
    paddingTop: 22,
    paddingHorizontal: 22,
    paddingBottom: 20,
    borderRadius: 28,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.4)',
    alignItems: 'center',
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  heroArch: {
    width: 64,
    height: 42,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    backgroundColor: colors.rose,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 7,
  },
  heroLine: { width: 132, height: 1, backgroundColor: 'rgba(201,168,106,.6)' },
  heroText: {
    marginTop: 18,
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 30,
    lineHeight: 37,
    color: colors.bordeaux,
  },
  heroFooter: {
    marginTop: 14,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.soft,
  },
  answerCard: { marginTop: 14, padding: 16 },
  note: {
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(233,195,192,.35)',
  },
  noteText: { fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.bordeaux },
  reactWrap: { marginTop: 12 },
  reactLabel: { fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.soft },
  reactRow: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reactChip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(110,36,52,.3)',
    backgroundColor: colors.white,
  },
  reactChipOn: { backgroundColor: colors.bordeaux, borderColor: colors.bordeaux },
  reactText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.bordeaux },
  answerHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  answerName: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.ink },
  sealed: { fontFamily: 'Nunito_700Bold', fontSize: 12, color: colors.soft },
  count: { fontFamily: 'Nunito_700Bold', fontSize: 12, color: colors.soft },
  answerText: {
    marginTop: 10,
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 20,
    lineHeight: 27,
    color: colors.ink,
  },
  veil: {
    marginTop: 12,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lock: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockText: {
    marginTop: 12,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  revealTitle: {
    marginTop: 24,
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 30,
    lineHeight: 33,
    color: colors.bordeaux,
  },
  // Its height is kept from the start: the answers below never jump.
  revealHeart: { marginTop: 14, height: 178, alignItems: 'center' },
  revealQuestion: {
    marginTop: 14,
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 22,
    lineHeight: 28,
    color: colors.ink,
  },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(43,33,30,.34)' },
  // On a tablet, the sheet keeps a phone's width, in the middle.
  sheet: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    marginTop: 'auto',
    paddingTop: 10,
    paddingHorizontal: 20,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.cream,
  },
  grabber: {
    width: 36,
    height: 5,
    alignSelf: 'center',
    marginBottom: 8,
    borderRadius: 3,
    backgroundColor: 'rgba(107,94,87,.3)',
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 28, color: colors.bordeaux },
  sheetSub: { fontFamily: 'Nunito_400Regular', fontSize: 14, lineHeight: 20, color: colors.soft },
  close: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
