// Le cœur tissé, à l'écran. Ses règles sont dans lib/settimana.ts et son dessin
// dans lib/filo.ts. Il ne se redessine que pendant qu'un fil traverse ; quand il
// respire ou qu'il bat, c'est la vue qui le porte qui grandit.
import { useFocusEffect } from 'expo-router';
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, {
  ClipPath,
  Defs,
  G,
  LinearGradient,
  Path,
  Stop,
  type GProps,
  type PathProps,
} from 'react-native-svg';
import { chain, easeOut, track, type Track } from '../lib/cuori';
import {
  cut,
  edgeWay,
  HEART,
  HEART_BOX,
  HEM,
  HEM_LENGTH,
  HEM_WIDTH,
  isThrough,
  LOOM,
  OVER,
  shades,
  strands,
  THREAD_LENGTH,
  way,
  type Side,
  type Weave,
} from '../lib/filo';
import { crossingsBetween, isWoven, type Crossing } from '../lib/settimana';
import { colors } from '../theme/colors';
import { useReducedMotion } from './motion';

/** `Animated` adds `collapsable`, which only a view knows: a drawing goes without. */
const animated = <P extends object>(Shape: ComponentType<P>) =>
  Animated.createAnimatedComponent(function Moving(all: P & { collapsable?: boolean }) {
    const props = { ...all };
    delete props.collapsable;
    return <Shape {...props} />;
  });
const AnimatedG = animated<GProps>(G);
const AnimatedPath = animated<PathProps>(Path);

const VIEW_BOX = `${HEART_BOX.x} ${HEART_BOX.y} ${HEART_BOX.width} ${HEART_BOX.height}`;
export const cuoreHeight = (width: number) => (width * HEART_BOX.height) / HEART_BOX.width;
const clamp = (t: Animated.Value, k: Track) => t.interpolate({ ...k, extrapolate: 'clamp' });

// ── Ce qui traverse ────────────────────────────────────────────────────────

const CROSS_MS = 1150;
const crossing = Easing.bezier(0.45, 0.05, 0.3, 1);
/** Between two threads that leave together: a whole week weaves itself in order. */
const NEXT_MS = 170;
/** At the end the stitches come out, and the shade where the threads cross. */
const FINISH_MS = 400;

/** The threads on their way, drawn on one value that goes from 0 to 1. */
interface Batch {
  moves: readonly Crossing[];
  run: Animated.Value;
}
const AT_REST: Batch = { moves: [], run: new Animated.Value(0) };

const batchMs = (b: Batch) => (b.moves.length - 1) * NEXT_MS + CROSS_MS + 100;

function useBatch(weave: Weave): Batch {
  const still = useReducedMotion();
  const [drawn, setDrawn] = useState({ weave, batch: AT_REST });
  let { batch } = drawn;
  if (drawn.weave !== weave) {
    const moves = still ? [] : crossingsBetween(drawn.weave, weave);
    if (moves.length) batch = { moves, run: new Animated.Value(0) };
    // Something else changed: what is crossing goes on, unless its week is over.
    else if (batch.moves.some((m) => weave[m.side][m.index]?.color !== m.color)) batch = AT_REST;
    setDrawn({ weave, batch });
  }
  useEffect(() => {
    if (batch === AT_REST) return;
    const play = Animated.timing(batch.run, {
      toValue: 1,
      duration: batchMs(batch),
      easing: Easing.linear,
      // The phone cannot play the dash of a drawing on its own.
      useNativeDriver: false,
    });
    play.start(({ finished }) => {
      if (finished) setDrawn((now) => ({ ...now, batch: AT_REST }));
    });
    return () => play.stop();
  }, [batch]);
  return batch;
}

const HEM_MS = 1600;

/**
 * What is left to sew of the golden hem: sewn once, when the sentence of the
 * week becomes whole under the person's eyes, after the threads on their way.
 * Null when nothing moves: it is simply there, or not.
 */
function useSewing(hem: boolean, batch: Batch): Animated.Value | null {
  const still = useReducedMotion();
  const [drawn, setDrawn] = useState<{ hem: boolean; left: Animated.Value | null }>({
    hem,
    left: null,
  });
  let { left } = drawn;
  if (drawn.hem !== hem) {
    left = hem && !still ? new Animated.Value(HEM_LENGTH) : null;
    setDrawn({ hem, left });
  }
  useEffect(() => {
    if (!left) return;
    const sew = Animated.timing(left, {
      toValue: 0,
      delay: batch === AT_REST ? 0 : batchMs(batch),
      duration: HEM_MS,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: false,
    });
    sew.start(({ finished }) => {
      if (finished) setDrawn((now) => ({ ...now, left: null }));
    });
    return () => sew.stop();
  }, [left]);
  return left;
}

/** `onRest`, once all that was moving has stopped. */
function useRest(moving: boolean, onRest: (() => void) | undefined) {
  const rest = useRef(onRest);
  rest.current = onRest;
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current && !moving) rest.current?.();
    moved.current = moving;
  }, [moving]);
}

// ── Le dessin ──────────────────────────────────────────────────────────────

/** A ribbon, and its darker edge. */
function Ribbon({ d, color, opacity = 1 }: { d: string; color: string; opacity?: number }) {
  return (
    <>
      <Path d={d} fill="none" stroke={cut(color)} strokeWidth={10} strokeOpacity={opacity} />
      <Path d={d} fill="none" stroke={color} strokeWidth={8.9} strokeOpacity={opacity} />
    </>
  );
}

/** The golden hem, all around the heart; `sewing`: what is left of it to sew. */
function Hem({
  width = HEM_WIDTH,
  sewing = null,
}: {
  width?: number;
  sewing?: Animated.Value | null;
}) {
  const line = { d: HEART, fill: 'none', stroke: HEM, strokeWidth: width } as const;
  return sewing ? (
    <AnimatedPath {...line} strokeDasharray={HEM_LENGTH} strokeDashoffset={sewing} />
  ) : (
    <Path {...line} />
  );
}

/**
 * The heart on its loom. `layer` draws the threads of one side: those of the
 * right, those of the left over them, then those of the right again in one
 * square out of two. `children` lies on top, then `hem` around it all. `mini`:
 * among others, its colours only.
 */
function Woven({
  id,
  width,
  mini = false,
  layer,
  defs,
  hem,
  children,
}: {
  id: string;
  width: number;
  mini?: boolean;
  layer: (side: Side) => ReactNode;
  defs?: ReactNode;
  hem?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Svg width={width} height={cuoreHeight(width)} viewBox={VIEW_BOX}>
      <Defs>
        <ClipPath id={`${id}heart`}>
          <Path d={HEART} />
        </ClipPath>
        <ClipPath id={`${id}over`}>
          <Path d={OVER} />
        </ClipPath>
        {defs}
      </Defs>
      {mini ? null : <Path d={HEART} transform="translate(2 3.4) rotate(45)" fill="#e9d3c3" />}
      <G transform="rotate(45)">
        <Path d={HEART} fill="#f3e5d5" />
        <G clipPath={`url(#${id}heart)`}>
          {mini ? null : <Path d={LOOM} fill="none" stroke="#e2cdb8" strokeWidth={0.5} />}
          {layer('right')}
          {layer('left')}
          <G clipPath={`url(#${id}over)`}>{layer('right')}</G>
          {children}
        </G>
        {hem}
      </G>
    </Svg>
  );
}

function Passing({ move, order, batch }: { move: Crossing; order: number; batch: Batch }) {
  const hidden = useMemo(() => {
    const [from, to] = [order * NEXT_MS, order * NEXT_MS + CROSS_MS];
    const path = (p: number) => move.from + (move.to - move.from) * crossing(p);
    return clamp(batch.run, track(from / batchMs(batch), to / batchMs(batch), path, 20));
  }, [move, order, batch]);
  return (
    <AnimatedG strokeDasharray={THREAD_LENGTH} strokeDashoffset={hidden}>
      <Ribbon d={way(move.side, move.index)} color={move.color} />
    </AnimatedG>
  );
}

const STITCH = {
  fill: 'none',
  stroke: '#fff6ea',
  strokeWidth: 0.42,
  strokeDasharray: '1.5 1.1',
} as const;
const SEWN = 0.62;

/** Two rows of stitches along each of these threads. */
const stitches = (side: Side, indexes: readonly number[]) =>
  indexes.map((i) => way(side, i, -3.2) + way(side, i, 3.2)).join('');

/** The threads of one side: those at rest, gathered by colour, then those on their way. */
function Threads({ side, weave, batch }: { side: Side; weave: Weave; batch: Batch }) {
  const moving = (i: number) => batch.moves.some((m) => m.side === side && m.index === i);
  const through = weave[side].flatMap((t, i) => (isThrough(t) ? [i] : []));
  const sewn = through.filter((i) => !moving(i));
  const toSew = through.filter(moving);
  const sewing = useMemo(
    () =>
      clamp(batch.run, {
        inputRange: [1 - FINISH_MS / batchMs(batch), 1],
        outputRange: [0, SEWN],
      }),
    [batch],
  );
  return (
    <>
      {strands(weave, side, (i) => !moving(i)).map((s) => (
        <Ribbon key={s.color} {...s} />
      ))}
      {weave[side].map((t, i) =>
        t.state === 'waiting' && t.color && !moving(i) ? (
          <Ribbon key={i} d={edgeWay(side, i)} color={t.color} />
        ) : null,
      )}
      {batch.moves.map((m, order) =>
        m.side === side ? <Passing key={m.index} move={m} order={order} batch={batch} /> : null,
      )}
      {sewn.length ? <Path {...STITCH} d={stitches(side, sewn)} strokeOpacity={SEWN} /> : null}
      {toSew.length ? (
        <AnimatedPath {...STITCH} d={stitches(side, toSew)} strokeOpacity={sewing} />
      ) : null}
    </>
  );
}

const SHADE = [
  [0, 0.34],
  [0.2, 0],
  [0.8, 0],
  [1, 0.34],
] as const;

const Drawing = memo(function Drawing({
  weave,
  width,
  onRest,
}: {
  weave: Weave;
  width: number;
  /** The threads and the hem that were on their way are in place. */
  onRest?: (() => void) | undefined;
}) {
  // Several hearts share a page on the web: each has its own names.
  const id = useId();
  const batch = useBatch(weave);
  const sewing = useSewing(weave.hem, batch);
  useRest(batch !== AT_REST || !!sewing, onRest);
  const coming = useMemo(
    () =>
      clamp(batch.run, { inputRange: [1 - FINISH_MS / batchMs(batch), 1], outputRange: [0, 1] }),
    [batch],
  );
  const fresh = (row: number, col: number) =>
    batch.moves.some((m) => m.index === (m.side === 'left' ? row : col));
  const shade = (list: ReturnType<typeof shades>) =>
    list.map((s) => <Path key={s.d} d={s.d} fill={`url(#${id}${s.along})`} />);
  return (
    <Woven
      id={id}
      width={width}
      layer={(side) => <Threads side={side} weave={weave} batch={batch} />}
      hem={weave.hem ? <Hem sewing={sewing} /> : null}
      defs={
        <>
          <LinearGradient id={`${id}x`} x1="0" y1="0" x2="1" y2="0">
            {SHADE.map(([at, o]) => (
              <Stop key={at} offset={at} stopColor="#2b0d14" stopOpacity={o} />
            ))}
          </LinearGradient>
          <LinearGradient id={`${id}y`} x1="0" y1="0" x2="0" y2="1">
            {SHADE.map(([at, o]) => (
              <Stop key={at} offset={at} stopColor="#2b0d14" stopOpacity={o} />
            ))}
          </LinearGradient>
        </>
      }
    >
      {shade(shades(weave, (row, col) => !fresh(row, col)))}
      {batch.moves.length ? (
        <AnimatedG fillOpacity={coming}>{shade(shades(weave, fresh))}</AnimatedG>
      ) : null}
    </Woven>
  );
});

// ── Une soirée sous le doigt ───────────────────────────────────────────────

/** What is left of the other threads while an evening is looked at. */
const FADED = 0.2;
const LIT_MS = 220;

/** The same heart, with the two threads of one evening and the others faded. */
const OneEvening = memo(function OneEvening({
  weave,
  width,
  lit,
}: {
  weave: Weave;
  width: number;
  lit: number;
}) {
  const id = useId();
  const layer = (side: Side) => {
    const thread = weave[side][lit];
    return (
      <>
        {strands(weave, side, (i) => i !== lit).map((s) => (
          <Ribbon key={s.color} {...s} opacity={FADED} />
        ))}
        {weave[side].map((t, i) =>
          t.state === 'waiting' && t.color ? (
            <Ribbon key={i} d={edgeWay(side, i)} color={t.color} opacity={i === lit ? 1 : FADED} />
          ) : null,
        )}
        {isThrough(thread) && thread?.color ? (
          <>
            <Ribbon d={way(side, lit)} color={thread.color} />
            <Path {...STITCH} d={stitches(side, [lit])} strokeOpacity={SEWN} />
          </>
        ) : null}
      </>
    );
  };
  return <Woven id={id} width={width} layer={layer} hem={weave.hem ? <Hem /> : null} />;
});

/** Laid over the heart, it comes and goes without redrawing it. */
function Lit({ weave, width, lit }: { weave: Weave; width: number; lit: number | null }) {
  const still = useReducedMotion();
  const on = useRef(new Animated.Value(0)).current;
  // The last evening touched stays there while it fades away.
  const [shown, setShown] = useState(lit);
  if (lit !== null && lit !== shown) setShown(lit);
  useEffect(() => {
    const fade = Animated.timing(on, {
      toValue: lit === null ? 0 : 1,
      duration: still ? 0 : LIT_MS,
      useNativeDriver: true,
    });
    fade.start(({ finished }) => {
      if (finished && lit === null) setShown(null);
    });
    return () => fade.stop();
  }, [lit, on, still]);
  if (shown === null) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: on }]}>
      <OneEvening weave={weave} width={width} lit={shown} />
    </Animated.View>
  );
}

/** Among the others the hem is a little wider, or it would be lost. */
const MINI_HEM = 2;

/** A heart among the others: its colours only, drawn once. */
export const MiniCuore = memo(function MiniCuore({
  weave,
  width,
}: {
  weave: Weave;
  width: number;
}) {
  const id = useId();
  const layer = (side: Side) => strands(weave, side).map((s) => <Ribbon key={s.color} {...s} />);
  return (
    <View pointerEvents="none" aria-hidden>
      <Woven
        id={id}
        width={width}
        mini
        layer={layer}
        hem={weave.hem ? <Hem width={MINI_HEM} /> : null}
      />
    </View>
  );
});

// ── Il respire, et il bat ──────────────────────────────────────────────────

const BREATH_MS = 3600;
const BEAT_MS = 1100;
const WAVE_LATE_MS = 240;
const BEATS_MS = 2 * BEAT_MS + WAVE_LATE_MS;
const TWICE = [0, BEAT_MS] as const;

const smooth = (p: number) => p * p * (3 - 2 * p);
/** The scale of the heart over its two beats: up, back, up a little less, back. */
const BEATS = chain(
  ...TWICE.flatMap((from) =>
    [
      [0, 1],
      [176, 1.065],
      [308, 0.995],
      [462, 1.05],
      [638, 1],
    ].flatMap(([at, scale], i, all) => {
      const before = all[i - 1];
      if (!before) return [];
      return track(
        (from + before[0]!) / BEATS_MS,
        (from + at!) / BEATS_MS,
        (p) => before[1]! + (scale! - before[1]!) * smooth(p),
        6,
      );
    }),
  ),
);
/** Two outlines leave the heart at each beat, one just after the other. */
const WAVES = TWICE.flatMap((from) =>
  [from, from + WAVE_LATE_MS].map((at) => {
    const window = [at / BEATS_MS, (at + 0.9 * BEAT_MS) / BEATS_MS] as const;
    return {
      opacity: chain(
        { inputRange: [window[0] - 0.001], outputRange: [0] },
        track(...window, (p) => 0.75 * (1 - easeOut(p))),
      ),
      scale: track(...window, (p) => 1 + 0.2 * easeOut(p)),
    };
  }),
);

const living = new Set<() => void>();

/** The heart on screen beats twice: a « Ti penso » is here, or someone comes back to it. */
export function beatHeart(): void {
  for (const beat of living) beat();
}

function useLife(live: boolean) {
  const still = useReducedMotion();
  const air = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const [beating, setBeating] = useState(false);
  const own = useRef<(() => void) | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!live || still) return;
      const breath = (toValue: number) =>
        Animated.timing(air, {
          toValue,
          duration: BREATH_MS,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        });
      const breathing = Animated.loop(Animated.sequence([breath(1), breath(0)]));
      breathing.start();
      const beats = Animated.timing(pulse, {
        toValue: 1,
        duration: BEATS_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      });
      const beat = () => {
        beats.reset();
        setBeating(true);
        beats.start(({ finished }) => {
          if (finished) setBeating(false);
        });
      };
      living.add(beat);
      own.current = beat;
      return () => {
        living.delete(beat);
        own.current = null;
        breathing.stop();
        beats.reset();
        air.setValue(0);
        setBeating(false);
      };
    }, [air, pulse, live, still]),
  );
  const { scale, waves } = useMemo(
    () => ({
      scale: [
        { scale: air.interpolate({ inputRange: [0, 1], outputRange: [1, 1.016] }) },
        { scale: clamp(pulse, BEATS) },
      ],
      waves: WAVES.map((w) => ({
        opacity: clamp(pulse, w.opacity),
        transform: [{ scale: clamp(pulse, w.scale) }],
      })),
    }),
    [air, pulse],
  );
  /** This heart alone: its week is woven, on a page that may no longer be on screen. */
  const beat = useCallback(() => own.current?.(), []);
  return { scale, waves: beating ? waves : [], beat };
}

/**
 * The heart of a week. Decoration: what it says is written on the button or the
 * page around it. `live`: it breathes, and `beatHeart` makes it beat. `lit`: the
 * evening looked at (0 = Monday), its two threads alone keep their colours.
 */
export const Cuore = memo(function Cuore({
  weave,
  width,
  live = false,
  lit = null,
}: {
  weave: Weave;
  width: number;
  live?: boolean;
  lit?: number | null;
}) {
  const { scale, waves, beat } = useLife(live);
  const onRest = live && isWoven(weave) ? beat : undefined;
  const size = { width, height: cuoreHeight(width) };
  return (
    <View pointerEvents="none" aria-hidden testID="cuore" style={size}>
      {waves.map((wave, i) => (
        <Animated.View key={i} style={[StyleSheet.absoluteFill, wave]}>
          <Svg {...size} viewBox={VIEW_BOX}>
            <Path
              d={HEART}
              transform="rotate(45)"
              fill="none"
              stroke={colors.terracotta}
              strokeWidth={1.2}
            />
          </Svg>
        </Animated.View>
      ))}
      <Animated.View style={{ transform: scale }}>
        <Drawing weave={weave} width={width} onRest={onRest} />
        <Lit weave={weave} width={width} lit={lit} />
      </Animated.View>
    </View>
  );
});
