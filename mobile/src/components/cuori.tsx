// Les cœurs à l'écran : ceux, pâles, qui montent derrière Oggi et Noi ; le
// bouton qui bat ; et la scène posée sur toute l'app, où un « Ti penso » part,
// arrive, et où les deux moitiés se rejoignent. Les chemins sont dans
// lib/cuori.ts. Rien ici ne prend le toucher, et tout s'arrête quand le
// téléphone demande moins de mouvement.
import { useFocusEffect, useIsFocused } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {
  chain,
  DRIFT,
  easeIn,
  easeOut,
  EMBERS,
  flight,
  HEART,
  LEFT_HALF,
  PAGE_MARGIN,
  RIGHT_HALF,
  SEAM,
  track,
  type DriftHeart,
  type FlyingHeart,
  type HeartTint,
  type Track,
} from '../lib/cuori';
import { heartbeat } from '../lib/haptics';
import { JOIN } from '../lib/svelare';
import { colors } from '../theme/colors';
import { type } from '../theme/type';
import { useReducedMotion } from './motion';

/** Decoration: never touched, never read aloud. */
const DECOR = { pointerEvents: 'none', 'aria-hidden': true } as const;

const move = (t: Animated.Value, k: Track) => t.interpolate({ ...k, extrapolate: 'clamp' });
const turn = (t: Animated.Value, k: Track) =>
  t.interpolate({
    inputRange: k.inputRange,
    outputRange: k.outputRange.map((deg) => `${deg}deg`),
    extrapolate: 'clamp',
  });

/** One value, from 0 to 1 at a steady pace: every path is drawn on it. */
function useRun(ms: number, onDone?: () => void, delay = 0) {
  const t = useRef(new Animated.Value(0)).current;
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const run = Animated.timing(t, {
      toValue: 1,
      duration: ms,
      delay,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    // Ended, or cut short by the phone itself: nothing may stay on the stage.
    let gone = false;
    run.start(() => {
      if (!gone) done.current?.();
    });
    return () => {
      gone = true;
      run.stop();
    };
  }, [t, ms, delay]);
  return t;
}

// ── Le dessin ──────────────────────────────────────────────────────────────

const PATH = { whole: HEART, left: LEFT_HALF, right: RIGHT_HALF } as const;

/** `rim`: a cream edge, so that it stands out on the bordeaux card too. */
const Heart = memo(function Heart({
  size,
  tint,
  part = 'whole',
  rim,
}: {
  size: number;
  tint: HeartTint;
  part?: keyof typeof PATH;
  rim?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {rim ? (
        <Path
          d={PATH[part]}
          fill={colors.creamWarm}
          stroke={colors.creamWarm}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      ) : null}
      <Path d={PATH[part]} fill={colors[tint]} />
    </Svg>
  );
});

// ── Le fond ────────────────────────────────────────────────────────────────

/** Width of the centred column on a tablet (`app/_layout.tsx`). */
const COLUMN = 640;

/** `from` and `across`: the room it has from side to side; `rise`: where it goes, bottom to top. */
function Drifting({
  heart: h,
  from = 0,
  across,
  rise: [low, high],
}: {
  heart: DriftHeart;
  from?: number;
  across: number;
  rise: readonly [number, number];
}) {
  const t = useRef(new Animated.Value(h.at)).current;
  useEffect(() => {
    const rise = (seconds: number) =>
      Animated.timing(t, {
        toValue: 1,
        duration: seconds * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      });
    let again: Animated.CompositeAnimation | null = null;
    // It starts on its way already, then crosses the whole screen each time.
    const first = rise(h.seconds * (1 - h.at));
    first.start(({ finished }) => {
      if (!finished) return;
      t.setValue(0);
      again = Animated.loop(rise(h.seconds));
      again.start();
    });
    return () => {
      first.stop();
      again?.stop();
    };
  }, [t, h]);
  const style = useMemo(() => {
    const wave = (p: number) => Math.sin(p * Math.PI * 4);
    return {
      opacity: move(t, {
        inputRange: [0, 0.12, 0.8, 1],
        outputRange: [0, h.opacity, h.opacity, 0],
      }),
      transform: [
        {
          translateX: move(
            t,
            track(0, 1, (p) => h.sway * wave(p), 24),
          ),
        },
        { translateY: move(t, { inputRange: [0, 1], outputRange: [low, high] }) },
        {
          rotate: turn(
            t,
            track(0, 1, (p) => h.tilt + 5 * wave(p), 24),
          ),
        },
      ],
    };
  }, [t, h, low, high]);
  return (
    <Animated.View style={[st.at, { left: from + h.x * across - h.size / 2 }, style]}>
      <Heart size={h.size} tint={h.tint} />
    </Animated.View>
  );
}

/** First child of a page: a few pale hearts rise along it, while it is on screen. */
export function HeartsDrift() {
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const focused = useIsFocused();
  if (still || !focused) return null;
  return (
    <View {...DECOR} testID="cuori-fondo" style={[StyleSheet.absoluteFill, st.clip]}>
      {DRIFT.map((h) => (
        <Drifting
          key={h.at}
          heart={h}
          from={PAGE_MARGIN / 2}
          across={Math.min(width, COLUMN) - PAGE_MARGIN}
          rise={[height + 40, -60]}
        />
      ))}
    </View>
  );
}

/**
 * First child of the band that holds the heart of the week: the same, tone on
 * tone. They come and go inside it, whole.
 */
export function HeartsEmbers({ style }: { style?: StyleProp<ViewStyle> }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const still = useReducedMotion();
  const focused = useIsFocused();
  if (still || !focused) return null;
  return (
    <View
      {...DECOR}
      testID="cuori-carta"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((was) => (was?.width === width && was.height === height ? was : { width, height }));
      }}
      style={[StyleSheet.absoluteFill, st.clip, style]}
    >
      {size
        ? EMBERS.map((h) => (
            <Drifting key={h.x} heart={h} across={size.width} rise={[size.height - h.size, 0]} />
          ))
        : null}
    </View>
  );
}

// ── Le bouton qui bat ──────────────────────────────────────────────────────

const BEAT_MS = 4600;
const bump = (from: number, to: number, by: number) =>
  track(from, to, (p) => 1 + by * Math.sin(p * Math.PI), 8);

/** « Ti penso » at the top of Oggi: it beats, twice and then a rest, as a heart does. */
export function HeartButton({ onPress }: { onPress: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const still = useReducedMotion();
  useFocusEffect(
    useCallback(() => {
      if (still) return;
      const beat = Animated.loop(
        Animated.timing(t, {
          toValue: 1,
          duration: BEAT_MS,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      beat.start();
      return () => {
        beat.stop();
        t.setValue(0);
      };
    }, [t, still]),
  );
  const [scale, halo, spread] = useMemo(
    () => [
      move(t, chain(bump(0.02, 0.07, 0.2), bump(0.07, 0.13, 0.12))),
      move(t, { inputRange: [0, 0.03, 0.05, 0.26], outputRange: [0, 0, 0.55, 0] }),
      move(
        t,
        track(0.05, 0.26, (p) => 1 + 0.5 * easeOut(p)),
      ),
    ],
    [t],
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Ti penso"
      onPress={onPress}
      style={({ pressed }) => [st.button, pressed && { transform: [{ scale: 0.92 }] }]}
    >
      <Animated.View
        {...DECOR}
        style={[st.halo, { opacity: halo, transform: [{ scale: spread }] }]}
      />
      <View style={st.buttonFace}>
        <Animated.View style={{ transform: [{ scale }] }}>
          <Heart size={25} tint="terracotta" />
        </Animated.View>
      </View>
    </Pressable>
  );
}

// ── La scène ───────────────────────────────────────────────────────────────

export interface Point {
  x: number;
  y: number;
}

/**
 * `send`: my « Ti penso » leaves. `arrive`: my partner's comes in. `join`: the
 * two halves close. `burst`: a few small hearts, for a small joy.
 */
export type HeartPlay =
  | { kind: 'send'; from: Point | null }
  | { kind: 'arrive'; text: string }
  | { kind: 'join' }
  | { kind: 'burst'; from: Point | null };

let touch: Point | null = null;
let stage: ((play: HeartPlay) => void) | null = null;

/** On the root view: where the finger last was. It never takes the touch. */
export function noteTouch(e: GestureResponderEvent): boolean {
  touch = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
  return false;
}

/** To read as the button is pressed: the answer comes later, the finger has moved on. */
export const lastTouch = (): Point | null => touch;

export function playHearts(play: HeartPlay): void {
  stage?.(play);
}

function Flying({ t, heart: h, from }: { t: Animated.Value; heart: FlyingHeart; from: Point }) {
  const style = useMemo(() => {
    const at = (f: (p: number) => number) => track(h.from, h.to, f, 14);
    return {
      opacity: move(
        t,
        at((p) => (p < 0.12 ? p / 0.12 : p > 0.62 ? 1 - (p - 0.62) / 0.38 : 1)),
      ),
      transform: [
        {
          translateX: move(
            t,
            at((p) => h.dx * easeOut(p) + h.sway * Math.sin(p * Math.PI * 2)),
          ),
        },
        {
          translateY: move(
            t,
            at((p) => h.dy * easeOut(p)),
          ),
        },
        {
          scale: move(
            t,
            at((p) => (p < 0.25 ? 0.3 + 2.8 * p : 1 - 0.3 * (p - 0.25))),
          ),
        },
        {
          rotate: turn(
            t,
            at((p) => h.tilt * Math.sin(p * Math.PI * 1.5)),
          ),
        },
      ],
    };
  }, [t, h]);
  return (
    <Animated.View style={[st.at, { left: from.x - h.size / 2, top: from.y - h.size / 2 }, style]}>
      <Heart size={h.size} tint={h.tint} rim />
    </Animated.View>
  );
}

function Flight({
  from,
  count = 9,
  delay = 0,
  ms = 1900,
  high = 400,
  onDone,
}: {
  from: Point;
  count?: number;
  delay?: number;
  ms?: number;
  /** How far up they may go, if the page is tall enough. */
  high?: number;
  onDone?: () => void;
}) {
  const t = useRun(ms, onDone, delay);
  const hearts = useMemo(
    () => flight(count, Math.min(high, Math.max(200, from.y))),
    [count, high, from.y],
  );
  return hearts.map((h, i) => <Flying key={i} t={t} heart={h} from={from} />);
}

/** From under my finger to the middle of the screen; two beats; and away, to my partner. */
function Send({ from, onDone }: { from: Point; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const t = useRun(2500, onDone);
  const mid = useMemo(() => ({ x: width / 2, y: height * 0.42 }), [width, height]);
  const style = useMemo(() => {
    const [dx, dy] = [from.x - mid.x, from.y - mid.y];
    return {
      opacity: move(t, { inputRange: [0, 0.03, 0.8, 0.92], outputRange: [0, 1, 1, 0] }),
      transform: [
        {
          translateX: move(
            t,
            chain(
              track(0, 0.24, (p) => dx * (1 - easeOut(p))),
              track(0.5, 0.92, (p) => 16 * Math.sin(p * Math.PI * 1.5)),
            ),
          ),
        },
        {
          translateY: move(
            t,
            chain(
              track(0, 0.24, (p) => dy * (1 - easeOut(p))),
              track(0.5, 0.92, (p) => -(mid.y + 60) * easeIn(p)),
            ),
          ),
        },
        {
          scale: move(
            t,
            chain(
              track(0, 0.24, (p) => 0.26 + 0.74 * easeOut(p)),
              bump(0.28, 0.35, 0.16),
              bump(0.36, 0.44, 0.09),
              track(0.5, 0.92, (p) => 1 - 0.45 * p),
            ),
          ),
        },
      ],
    };
  }, [t, from, mid]);
  useEffect(() => {
    const beat = setTimeout(heartbeat, 700);
    return () => clearTimeout(beat);
  }, []);
  return (
    <>
      <Flight from={mid} delay={1150} />
      <Animated.View style={[st.at, { left: mid.x - 48, top: mid.y - 48 }, style]}>
        <Heart size={96} tint="terracotta" rim />
      </Animated.View>
    </>
  );
}

/** The veil is gone a moment after the heart: the few that flew away with it, too. */
const JOIN_MS = 1400;
const VEIL_LIFTS_MS = 260;

/** My half from the left, my partner's from the right: they close, beat, and the page is there. */
function Join({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const t = useRun(JOIN_MS, onDone);
  const mid = useMemo(() => ({ x: width / 2, y: height * 0.4 }), [width, height]);
  const s = useMemo(() => {
    const at = (ms: number) => ms / JOIN_MS;
    const closed = at(JOIN.closed);
    const leaves = at(JOIN.lifts - 80);
    const far = width / 2 + 90;
    const side = (dir: 1 | -1) => ({
      transform: [
        {
          translateX: move(
            t,
            track(0.02, closed, (p) => dir * far * (1 - easeOut(p))),
          ),
        },
        {
          rotate: turn(
            t,
            track(0.02, closed, (p) => dir * 24 * (1 - easeOut(p))),
          ),
        },
      ],
    });
    return {
      veil: {
        opacity: move(t, {
          inputRange: [0, at(JOIN.covered), at(JOIN.lifts), at(JOIN.lifts + VEIL_LIFTS_MS)],
          outputRange: [0, 1, 1, 0],
        }),
      },
      left: side(-1),
      right: side(1),
      seam: {
        opacity: move(t, {
          inputRange: [closed - 0.04, closed + 0.02, leaves],
          outputRange: [0, 1, 0.2],
        }),
      },
      ring: {
        opacity: move(t, {
          inputRange: [closed - 0.01, closed + 0.02, closed + 0.3],
          outputRange: [0, 0.7, 0],
        }),
        transform: [
          {
            scale: move(
              t,
              track(closed, closed + 0.3, (p) => 0.7 + 1.1 * easeOut(p)),
            ),
          },
        ],
      },
      // It leaves over the plain veil: never two hearts one on the other.
      whole: {
        opacity: move(t, { inputRange: [0, leaves, at(JOIN.gone)], outputRange: [1, 1, 0] }),
        transform: [
          {
            translateY: move(
              t,
              track(leaves, at(JOIN.gone), (p) => -30 * easeIn(p)),
            ),
          },
          {
            scale: move(
              t,
              chain(bump(closed, closed + 0.11, 0.17), bump(closed + 0.12, closed + 0.23, 0.1)),
            ),
          },
        ],
      },
    };
  }, [t, width]);
  useEffect(() => {
    const beat = setTimeout(heartbeat, JOIN.closed);
    return () => clearTimeout(beat);
  }, []);
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, st.veil, s.veil]} />
      <Animated.View style={[st.at, st.ring, { left: mid.x - 80, top: mid.y - 80 }, s.ring]} />
      <Flight from={mid} count={7} delay={JOIN.closed} ms={760} high={200} />
      <Animated.View style={[st.at, { left: mid.x - 66, top: mid.y - 66 }, s.whole]}>
        <Animated.View style={s.left}>
          <Heart size={132} tint="terracotta" part="left" />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, s.right]}>
          <Heart size={132} tint="bordeaux" part="right" />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, s.seam]}>
          <Svg width={132} height={132} viewBox="0 0 24 24">
            <Path d={SEAM} fill="none" stroke="#EBCB8B" strokeWidth={0.45} strokeLinecap="round" />
          </Svg>
        </Animated.View>
      </Animated.View>
    </>
  );
}

/** « Marco ti pensa » : their heart comes down onto a card, and beats. */
const ARRIVE_MS = 3400;
/** Then its card lifts, and what is under it shows again. */
const LIFTS_AT = 0.88;
export const ARRIVE_LIFTS_MS = ARRIVE_MS * LIFTS_AT;

function Arrive({ text, still, onDone }: { text: string; still: boolean; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const t = useRun(ARRIVE_MS, onDone);
  const top = height * 0.2;
  const s = useMemo(
    () => ({
      card: {
        opacity: move(t, { inputRange: [0, 0.08, LIFTS_AT, 1], outputRange: [0, 1, 1, 0] }),
        transform: still
          ? []
          : [
              {
                scale: move(
                  t,
                  track(0, 0.12, (p) => 0.92 + 0.08 * easeOut(p)),
                ),
              },
            ],
      },
      heart: still
        ? {}
        : {
            transform: [
              {
                translateY: move(
                  t,
                  track(0.02, 0.22, (p) => -(top + 120) * (1 - easeOut(p))),
                ),
              },
              {
                rotate: turn(
                  t,
                  track(0.02, 0.22, (p) => 20 * Math.sin(p * Math.PI * 2) * (1 - p)),
                ),
              },
              {
                scale: move(
                  t,
                  chain(
                    bump(0.24, 0.29, 0.2),
                    bump(0.3, 0.36, 0.11),
                    bump(0.56, 0.61, 0.16),
                    bump(0.62, 0.68, 0.09),
                  ),
                ),
              },
            ],
          },
    }),
    [t, still, top],
  );
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
    const beat = setTimeout(heartbeat, still ? 0 : 820);
    return () => clearTimeout(beat);
  }, [text, still]);
  return (
    <>
      <Animated.View style={[st.at, st.cardRow, { top }, s.card]}>
        <View style={st.card} accessibilityLiveRegion="polite">
          <Animated.View {...DECOR} style={s.heart}>
            <Heart size={76} tint="bordeaux" rim />
          </Animated.View>
          <Text style={st.cardText}>{text}</Text>
        </View>
      </Animated.View>
      {still ? null : <Flight from={{ x: width / 2, y: top + 62 }} count={8} delay={860} />}
    </>
  );
}

/** Above every page and under the lock; one of each kind at a time. */
export function HeartsStage() {
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const [plays, setPlays] = useState<(HeartPlay & { id: number })[]>([]);
  const ids = useRef(0);
  useEffect(() => {
    stage = (play) => {
      // Less motion: the phone still says it, and only the words appear.
      if (still && play.kind !== 'arrive') {
        if (play.kind !== 'burst') heartbeat();
        return;
      }
      setPlays((all) => [
        ...all.filter((p) => p.kind !== play.kind),
        { ...play, id: ++ids.current },
      ]);
    };
    return () => {
      stage = null;
    };
  }, [still]);
  if (!plays.length) return null;
  const born = (from: Point | null) => from ?? { x: width / 2, y: height * 0.72 };
  return (
    <View pointerEvents="none" testID="cuori-scena" style={[StyleSheet.absoluteFill, st.clip]}>
      {plays.map((p) => {
        const end = () => setPlays((all) => all.filter((x) => x.id !== p.id));
        if (p.kind === 'arrive')
          return <Arrive key={p.id} text={p.text} still={still} onDone={end} />;
        return (
          <View key={p.id} {...DECOR} style={StyleSheet.absoluteFill}>
            {p.kind === 'send' ? (
              <Send from={born(p.from)} onDone={end} />
            ) : p.kind === 'join' ? (
              <Join onDone={end} />
            ) : (
              <Flight from={born(p.from)} onDone={end} />
            )}
          </View>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  at: { position: 'absolute' },
  clip: { overflow: 'hidden' },
  button: { width: 48, height: 48 },
  buttonFace: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.5)',
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  halo: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.rose,
  },
  veil: { backgroundColor: colors.cream },
  ring: {
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 2,
    borderColor: colors.rose,
  },
  cardRow: { left: 0, right: 0, alignItems: 'center' },
  card: {
    alignItems: 'center',
    gap: 8,
    maxWidth: '84%',
    paddingTop: 22,
    paddingBottom: 20,
    paddingHorizontal: 34,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    backgroundColor: colors.creamWarm,
    shadowColor: colors.bordeaux,
    shadowOpacity: 0.2,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  cardText: { ...type.title, textAlign: 'center', color: colors.bordeaux },
});
