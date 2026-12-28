// « La frase a metà », à l'écran : les deux moitiés du cœur, le champ où l'on
// écrit la sienne, la page bordeaux où la phrase se lit entière, et sa carte
// sous le cœur de la semaine. Les règles et les textes sont dans lib/frase.ts.
import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { LEFT_HALF, RIGHT_HALF } from '../lib/cuori';
import { HALF_MAX, oneLine, type WeekCard } from '../lib/frase';
import { colors } from '../theme/colors';
import { type } from '../theme/type';
import { RoundButton } from './header';
import { CaretLeft, ShareNetwork } from './icons';
import { Press } from './press';
import { TextButton } from './ui';

// ── Le due metà ────────────────────────────────────────────────────────────

/** The heart of lib/cuori.ts without the air around it. */
const CROP = { x: 1.8, y: 3.2, width: 20.4, height: 18.2 } as const;
const PETAL = '#f7ddd3';

/** A heart in two: the beginning of the sentence on the left, its end on the right. */
export function TwoHalves({
  width,
  start,
  end,
}: {
  width: number;
  /** The colour of the half; null while it is still to write. */
  start: string | null;
  end: string | null;
}) {
  const half = (d: string, color: string | null) =>
    color ? (
      <Path d={d} fill={color} />
    ) : (
      <Path d={d} fill="none" stroke="#c99a88" strokeWidth={0.3} strokeDasharray="0.9 0.8" />
    );
  return (
    <View pointerEvents="none" aria-hidden style={{ alignSelf: 'center' }}>
      <Svg
        width={width}
        height={(width * CROP.height) / CROP.width}
        viewBox={`${CROP.x} ${CROP.y} ${CROP.width} ${CROP.height}`}
      >
        {/* The one still open goes under the other's edge. */}
        {half(RIGHT_HALF, end)}
        {half(LEFT_HALF, start)}
      </Svg>
    </View>
  );
}

/** My half in its colour, the other one still to come. */
export const MyHalf = ({ first }: { first: boolean }) => (
  <TwoHalves
    width={118}
    start={first ? colors.terracottaText : null}
    end={first ? null : colors.terracottaText}
  />
);

/** « La metà di Giulia è già sigillata. » */
export function SealedHalf({ text, first }: { text: string; first: boolean }) {
  return (
    <View style={styles.sealed}>
      <View pointerEvents="none" aria-hidden>
        <Svg width={19} height={34} viewBox={first ? '1.8 3.2 10.9 18.2' : '11.3 3.2 10.9 18.2'}>
          <Path d={first ? LEFT_HALF : RIGHT_HALF} fill={colors.terracottaText} />
        </Svg>
      </View>
      <Text style={styles.sealedText}>{text}</Text>
    </View>
  );
}

// ── Scrivere ───────────────────────────────────────────────────────────────

/** The words given to me, then mine, which go on from them. */
export function HalfCard({ starter, children }: { starter: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.starter}>{starter}</Text>
      {children}
    </View>
  );
}

export const HalfText = ({ text }: { text: string }) => <Text style={styles.words}>{text}</Text>;

export function HalfInput({
  starter,
  value,
  onChange,
}: {
  starter: string;
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={(text) => onChange(oneLine(text))}
      placeholder="la tua metà"
      placeholderTextColor={colors.soft}
      accessibilityLabel={`La tua metà: ${starter}`}
      maxLength={HALF_MAX}
      // Two lines on a narrow phone, but never a second paragraph.
      multiline
      scrollEnabled={false}
      submitBehavior="blurAndSubmit"
      returnKeyType="done"
      autoCapitalize="none"
      cursorColor={colors.terracotta}
      selectionColor={colors.terracotta}
      style={[styles.words, styles.input]}
    />
  );
}

// ── La frase intera ────────────────────────────────────────────────────────

const COME_MS = 700;

/** `unveiled`: false while the two halves meet above it (cuori.tsx); then it comes in. */
export function WholeSentence({
  text,
  signed,
  unveiled,
  sharing,
  onBack,
  onKeep,
  onShare,
}: {
  text: string;
  signed: string;
  unveiled: boolean;
  sharing: boolean;
  onBack: () => void;
  onKeep: () => void;
  onShare: () => void;
}) {
  const insets = useSafeAreaInsets();
  const small = useWindowDimensions().width < 350;
  const here = useRef(new Animated.Value(unveiled ? 1 : 0)).current;
  useEffect(() => {
    if (!unveiled) return;
    const come = Animated.timing(here, {
      toValue: 1,
      duration: COME_MS,
      useNativeDriver: true,
    });
    come.start();
    return () => come.stop();
  }, [here, unveiled]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bordeaux }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.whole,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 28 },
        ]}
      >
        <RoundButton icon={CaretLeft} label="Indietro" dark onPress={onBack} />
        <Animated.View
          pointerEvents={unveiled ? 'auto' : 'none'}
          style={{ flexGrow: 1, opacity: here }}
        >
          <View style={styles.wholeBody}>
            <TwoHalves width={132} start={colors.terracotta} end={PETAL} />
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={[styles.big, small && styles.bigSmall]}
            >
              {text}
            </Text>
            <Text style={styles.signed}>{signed}</Text>
          </View>
          <Press accessibilityRole="button" onPress={onKeep} style={[styles.pill, styles.keep]}>
            <Text style={[styles.pillText, { color: colors.bordeaux }]}>Tenetela</Text>
          </Press>
          <Press
            accessibilityRole="button"
            accessibilityState={{ disabled: sharing, busy: sharing }}
            disabled={sharing}
            onPress={onShare}
            style={[styles.pill, styles.share]}
          >
            <ShareNetwork size={20} color={colors.cream} />
            <Text style={styles.pillText}>{sharing ? 'Un attimo…' : "Condividi l'immagine"}</Text>
          </Press>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

// ── Sotto il cuore della settimana ─────────────────────────────────────────

export function SentenceCard({
  card,
  sharing,
  onOpen,
  onShare,
}: {
  card: WeekCard;
  sharing: boolean;
  onOpen: () => void;
  onShare: () => void;
}) {
  return (
    <View style={styles.weekCard}>
      <Text accessibilityRole="header" style={styles.weekTitle}>
        {card.title}
      </Text>
      {card.text ? <Text style={styles.weekText}>{card.text}</Text> : null}
      <Text style={styles.weekLine}>{card.line}</Text>
      {card.button ? (
        <TextButton label={card.button} onPress={onOpen} style={styles.weekButton} />
      ) : null}
      {card.text ? (
        <TextButton
          label={sharing ? 'Un attimo…' : 'Condividi la frase'}
          icon={ShareNetwork}
          onPress={() => !sharing && onShare()}
          style={styles.weekButton}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sealed: {
    marginTop: 18,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    paddingLeft: 14,
    paddingRight: 18,
    borderRadius: 24,
    backgroundColor: colors.blushDeep,
  },
  sealedText: { ...type.textStrong, flexShrink: 1, color: colors.bordeaux },
  card: {
    marginTop: 18,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.5)',
  },
  starter: { ...type.quoteBig, color: colors.soft },
  words: { ...type.card, marginTop: 4, color: colors.ink },
  input: {
    minHeight: 58,
    padding: 0,
    textAlignVertical: 'top',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  whole: { flexGrow: 1, paddingHorizontal: 20 },
  wholeBody: { flexGrow: 1, justifyContent: 'center', paddingBottom: 28 },
  big: { ...type.verse, marginTop: 26, textAlign: 'center', color: colors.cream },
  bigSmall: type.quoteBig,
  signed: { ...type.text, marginTop: 18, textAlign: 'center', color: colors.rose },
  pill: {
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  keep: { backgroundColor: PETAL },
  share: { marginTop: 12, borderWidth: 1, borderColor: '#d8a39b' },
  pillText: { ...type.bodyBold, color: colors.cream },
  weekCard: {
    marginTop: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.creamWarm,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.4)',
  },
  weekTitle: { ...type.textBold, color: colors.ink },
  weekText: { ...type.quoteBig, marginTop: 4, color: colors.bordeaux },
  weekLine: { ...type.text, marginTop: 4, color: colors.inkSoft },
  // Its own height is for the finger: the card keeps the same space around it.
  weekButton: { marginTop: 2, marginBottom: -10, marginLeft: -16, alignSelf: 'flex-start' },
});
