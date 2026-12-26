// Le rituel du soir, au centre d'Oggi : la carte bordeaux avec sa seule chose
// à faire, les fenêtres de la semaine qui s'allument, et la fin de soirée de
// Domanda. Les règles et les textes sont dans lib/rituale.ts.
import type { Icon } from 'phosphor-react-native';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Mood, TodayDTO } from '../api/types';
import {
  eveningMilestone,
  flameLine,
  weekWindows,
  type RitualStep,
  type RitualStepState,
  type RitualView,
  type WeekWindow,
} from '../lib/rituale';
import { colors } from '../theme/colors';
import { FaceImage, useProfilePhoto, type Who } from './avatar';
import { HeartsEmbers } from './cuori';
import { Check, CloudSun, Feather, Flame, LockSimple, PuzzlePiece } from './icons';
import { useReducedMotion } from './motion';
import { MOOD_ICON } from './oggi';
import { PrimaryButton } from './ui';

// ── Une fenêtre ────────────────────────────────────────────────────────────

/** An arched window with its four panes, as on a Tuscan house. */
function Pane({ w, h, fill, line }: { w: number; h: number; fill: string; line: string }) {
  const r = w / 2 - 1;
  const arch = `M1 ${h - 1} L1 ${r + 1} A${r} ${r} 0 0 1 ${w - 1} ${r + 1} L${w - 1} ${h - 1} Z`;
  return (
    <Svg width={w} height={h}>
      <Path d={arch} fill={fill} stroke={line} strokeWidth={1.25} />
      <Path
        d={`M${w / 2} 1 L${w / 2} ${h - 1} M1 ${r + 5} L${w - 1} ${r + 5}`}
        stroke={line}
        strokeWidth={1.25}
      />
    </Svg>
  );
}

const DAY = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'] as const;
const SAID = {
  lit: 'accesa',
  tonight: 'stasera',
  past: 'spenta',
  before: 'prima di cominciare',
  next: 'deve ancora arrivare',
} as const;

const LIGHT = {
  lit: { fill: '#EBCB8B', line: '#A8823F' },
  tonight: { fill: colors.creamWarm, line: colors.terracotta },
  past: { fill: 'rgba(107,94,87,.13)', line: 'rgba(107,94,87,.3)' },
  before: { fill: 'transparent', line: 'rgba(107,94,87,.18)' },
  next: { fill: 'transparent', line: 'rgba(201,168,106,.6)' },
} as const;
const DARK = {
  lit: { fill: '#EBCB8B', line: colors.bordeaux },
  tonight: { fill: 'rgba(253,247,238,.12)', line: colors.rose },
  past: { fill: 'rgba(253,247,238,.1)', line: 'rgba(233,195,192,.3)' },
  before: { fill: 'transparent', line: 'rgba(233,195,192,.2)' },
  next: { fill: 'transparent', line: 'rgba(233,195,192,.5)' },
} as const;

/** The seven evenings of the week. `dark`: on the bordeaux card. */
export function WeekWindows({
  windows,
  tonight,
  dark,
  lighting,
}: {
  windows: WeekWindow[];
  tonight: string;
  dark?: boolean;
  /** Tonight's window lights up in front of the person. */
  lighting?: boolean;
}) {
  const reduce = useReducedMotion();
  const glow = useRef(new Animated.Value(lighting ? 0 : 1)).current;
  useEffect(() => {
    if (!lighting) return;
    Animated.timing(glow, {
      toValue: 1,
      duration: 700,
      delay: 500,
      useNativeDriver: true,
    }).start();
  }, [lighting, glow]);
  const tone = dark ? DARK : LIGHT;
  return (
    <View
      accessible
      accessibilityLabel={`Le serate di questa settimana. ${windows
        .map((w, i) => `${DAY[i]}: ${SAID[w.state]}`)
        .join('. ')}`}
      style={styles.windows}
    >
      {windows.map((w) => {
        const now = w.day === tonight;
        const pane = <Pane w={30} h={38} {...tone[w.state]} />;
        return (
          <View key={w.day} style={styles.window}>
            {now && lighting && w.state === 'lit' ? (
              <View>
                <Pane w={30} h={38} {...tone.tonight} />
                <Animated.View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      opacity: glow,
                      transform: reduce
                        ? []
                        : [
                            {
                              scale: glow.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0.7, 1],
                              }),
                            },
                          ],
                    },
                  ]}
                >
                  {pane}
                </Animated.View>
              </View>
            ) : (
              pane
            )}
            <Text
              style={[
                styles.letter,
                { color: dark ? colors.rose : colors.soft },
                now && {
                  fontFamily: 'Nunito_800ExtraBold',
                  color: dark ? colors.cream : colors.bordeaux,
                },
              ]}
            >
              {w.letter}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

// ── La carte du soir ───────────────────────────────────────────────────────

const HERO_RADIUS = 28;

/** Someone's round: full once they are here today, dashed and faded until then. */
function Face({ name, who, here }: { name: string; who: Who; here: boolean }) {
  const photo = useProfilePhoto(who);
  return (
    <View
      style={[
        styles.face,
        { backgroundColor: who === 'me' ? colors.terracottaText : colors.bordeaux },
        here
          ? { borderColor: colors.cream }
          : {
              borderColor: colors.gold,
              borderStyle: 'dashed',
              backgroundColor: 'transparent',
            },
      ]}
    >
      <Text style={styles.faceText}>{(name.charAt(0) || '·').toUpperCase()}</Text>
      <FaceImage photo={photo} dim={!here} />
    </View>
  );
}

const STEP_SAID: Record<RitualStepState, string> = {
  done: 'fatto',
  now: 'adesso',
  sealed: 'sigillata',
  next: 'dopo',
};

function StepArch({
  label,
  state,
  icon: I,
  onPress,
}: {
  label: string;
  state: RitualStepState;
  icon: Icon;
  onPress: () => void;
}) {
  const done = state === 'done';
  const Shown = state === 'sealed' ? LockSimple : I;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${STEP_SAID[state]}`}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && { opacity: 0.8 }]}
    >
      <View
        style={[
          styles.stepArch,
          done
            ? { backgroundColor: '#EBCB8B', borderColor: '#EBCB8B' }
            : state === 'next'
              ? { borderColor: 'rgba(233,195,192,.45)' }
              : { borderColor: '#EBCB8B', backgroundColor: '#7C3947' },
        ]}
      >
        <Shown
          size={20}
          color={done ? colors.bordeaux : state === 'next' ? colors.rose : colors.cream}
        />
      </View>
      <View style={styles.stepText}>
        {done ? <Check size={12} color="#EBCB8B" weight="bold" /> : null}
        <Text style={[styles.stepLabel, state === 'now' && styles.stepNow]}>{label}</Text>
      </View>
    </Pressable>
  );
}

/** Smaller for a long question: the button below stays on a small screen. */
function titleSize(text: string): { fontSize: number; lineHeight: number } {
  if (text.length > 84) return { fontSize: 23, lineHeight: 28 };
  if (text.length > 58) return { fontSize: 26, lineHeight: 31 };
  return { fontSize: 29, lineHeight: 34 };
}

export function RitualHero({
  view,
  me,
  partner,
  here,
  mood,
  busy,
  onAction,
  onStep,
}: {
  view: RitualView;
  me: string;
  partner: string;
  here: { me: boolean; partner: boolean };
  /** My weather, shown in the first window once chosen. */
  mood: Mood | null;
  busy?: boolean;
  onAction: (action: NonNullable<RitualView['cta']>['action']) => void;
  onStep: (step: RitualStep) => void;
}) {
  const icons: Record<RitualStep, Icon> = {
    meteo: mood ? MOOD_ICON[mood] : CloudSun,
    domanda: Feather,
    gioco: PuzzlePiece,
  };
  const { cta } = view;
  return (
    <View style={styles.hero}>
      <HeartsEmbers radius={HERO_RADIUS} />
      <View style={styles.heroHead}>
        <Text style={styles.heroLabel}>Il vostro rituale</Text>
        <View
          accessible
          accessibilityLabel={
            here.me && here.partner
              ? `Oggi ci siete, tu e ${partner}`
              : here.me
                ? `Oggi manca solo ${partner}`
                : here.partner
                  ? `${partner} è già qui`
                  : 'Oggi vi aspetta'
          }
          style={{ flexDirection: 'row' }}
        >
          <Face name={me} who="me" here={here.me} />
          <View style={{ marginLeft: -7 }}>
            <Face name={partner} who="partner" here={here.partner} />
          </View>
        </View>
      </View>
      {view.meta ? <Text style={styles.heroMeta}>{view.meta}</Text> : null}
      <Text
        accessibilityRole="header"
        style={[
          styles.heroTitle,
          titleSize(view.title),
          view.question && { fontFamily: 'CormorantGaramond_500Medium_Italic' },
          view.meta ? { marginTop: 4 } : null,
        ]}
      >
        {view.title}
      </Text>
      <Text style={styles.heroLine}>{view.line}</Text>
      <View style={styles.steps}>
        <View style={styles.stepRule} />
        {view.steps.map((s) => (
          <StepArch
            key={s.key}
            label={s.label}
            state={s.state}
            icon={icons[s.key]}
            onPress={() => onStep(s.key)}
          />
        ))}
      </View>
      {cta ? (
        cta.quiet ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: !!busy, disabled: !!busy }}
            disabled={busy}
            onPress={() => onAction(cta.action)}
            style={({ pressed }) => [styles.quiet, (pressed || busy) && { opacity: 0.75 }]}
          >
            <Text style={styles.quietText}>{cta.label}</Text>
          </Pressable>
        ) : (
          <PrimaryButton
            label={cta.label}
            onPress={() => onAction(cta.action)}
            style={{ marginTop: 18, shadowColor: '#000', shadowOpacity: 0.18 }}
          />
        )
      ) : null}
    </View>
  );
}

// ── Le vostre serate ───────────────────────────────────────────────────────

/** This week's windows and the flame; a touch opens the couple's story. */
export function EveningsStrip({ today, onOpen }: { today: TodayDTO; onOpen: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Le vostre serate. Fiamma: ${flameLine(today)}`}
      accessibilityHint="Apre le vostre risposte passate"
      onPress={onOpen}
      style={({ pressed }) => [styles.evenings, pressed && styles.pressed]}
    >
      <View style={styles.eveningsHead}>
        <Text style={styles.label}>Le vostre serate</Text>
        <View style={styles.flame}>
          <Flame size={16} color={colors.terracotta} weight="fill" />
          <Text style={styles.flameText}>{flameLine(today)}</Text>
        </View>
      </View>
      <WeekWindows windows={weekWindows(today)} tonight={today.day} />
    </Pressable>
  );
}

// ── La découverte et la fin de soirée (Domanda) ────────────────────────────

/** Both have answered: nothing opens on its own, the two of them open it. */
export function DiscoverCard({
  question,
  me,
  partner,
  onOpen,
}: {
  question: string;
  me: string;
  partner: string;
  onOpen: () => void;
}) {
  return (
    <View style={[styles.hero, { alignItems: 'center', marginTop: 14 }]}>
      <HeartsEmbers radius={HERO_RADIUS} />
      <View style={{ flexDirection: 'row' }}>
        <Face name={me} who="me" here />
        <View style={{ marginLeft: -7 }}>
          <Face name={partner} who="partner" here />
        </View>
      </View>
      <Text
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={[styles.heroTitle, styles.centered, { fontSize: 29, lineHeight: 34 }]}
      >
        {'Le vostre risposte\nsono pronte.'}
      </Text>
      <Text style={styles.asked}>{`«${question}»`}</Text>
      <Text style={[styles.heroLine, styles.centered]}>
        Prendetevi un momento, poi apritele insieme.
      </Text>
      <PrimaryButton
        label="Scoprite le risposte"
        onPress={onOpen}
        style={{ marginTop: 18, alignSelf: 'stretch', shadowColor: '#000', shadowOpacity: 0.18 }}
      />
    </View>
  );
}

/** The evening is done: its window lights up, and nothing more is asked. */
export function EveningDone({
  today,
  played,
  lighting,
  onGame,
}: {
  today: TodayDTO;
  played: boolean;
  lighting: boolean;
  onGame: () => void;
}) {
  const said = eveningMilestone(today.couple.evenings);
  return (
    <View style={[styles.hero, { marginTop: 18 }]}>
      <HeartsEmbers radius={HERO_RADIUS} />
      <View style={styles.heroHead}>
        <Text style={styles.heroLabel}>Stasera, insieme</Text>
        <View style={styles.flame}>
          <Flame size={16} color="#EBCB8B" weight="fill" />
          <Text style={[styles.flameText, { color: colors.cream }]}>{flameLine(today)}</Text>
        </View>
      </View>
      <Text style={[styles.heroTitle, { fontSize: 26, lineHeight: 31 }]}>
        {said ?? "Un'altra finestra accesa, nella vostra settimana."}
      </Text>
      <View style={{ marginTop: 16 }}>
        <WeekWindows windows={weekWindows(today)} tonight={today.day} dark lighting={lighting} />
      </View>
      {played ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={onGame}
          style={({ pressed }) => [styles.quiet, pressed && { opacity: 0.75 }]}
        >
          <Text style={styles.quietText}>Un gioco, se vi va</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  windows: { flexDirection: 'row', justifyContent: 'space-between' },
  window: { width: 34, alignItems: 'center', gap: 5 },
  letter: { fontFamily: 'Nunito_700Bold', fontSize: 12 },
  hero: {
    marginTop: 18,
    padding: 20,
    borderRadius: HERO_RADIUS,
    backgroundColor: colors.bordeaux,
    shadowColor: colors.bordeaux,
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  heroHead: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroLabel: {
    flexShrink: 1,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.rose,
  },
  heroMeta: { marginTop: 8, fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.rose },
  heroTitle: {
    marginTop: 12,
    fontFamily: 'CormorantGaramond_600SemiBold',
    color: colors.cream,
  },
  heroLine: {
    marginTop: 8,
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    lineHeight: 21,
    color: colors.cream,
  },
  centered: { textAlign: 'center' },
  asked: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 20,
    lineHeight: 25,
    color: colors.rose,
  },
  face: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceText: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 16, color: colors.cream },
  steps: { marginTop: 18, flexDirection: 'row', justifyContent: 'space-between' },
  // The line that joins the three windows, behind them.
  stepRule: {
    position: 'absolute',
    left: '16%',
    right: '16%',
    top: 26,
    height: 1,
    backgroundColor: 'rgba(233,195,192,.35)',
  },
  step: { flex: 1, minHeight: 66, alignItems: 'center', gap: 6 },
  stepArch: {
    width: 44,
    height: 48,
    borderWidth: 1.5,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: colors.bordeaux,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepLabel: { fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.rose },
  stepNow: { fontFamily: 'Nunito_800ExtraBold', color: colors.cream },
  quiet: {
    marginTop: 18,
    alignSelf: 'stretch',
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(233,195,192,.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 16, color: colors.cream },
  evenings: { paddingTop: 14, paddingBottom: 14, paddingHorizontal: 16 },
  pressed: { backgroundColor: 'rgba(196,102,59,.08)' },
  eveningsHead: {
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  label: {
    flexShrink: 1,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.soft,
  },
  flame: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  flameText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, color: colors.bordeaux },
});
