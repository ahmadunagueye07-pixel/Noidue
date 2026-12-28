// Disegna il tuo partner : une feuille carrée, un seul crayon, le doigt.
import { memo, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { addPoint, isFull, SHEET, strokePath, toSheet } from '../lib/drawing';
import { colors } from '../theme/colors';

const PEN = 9;

/** All the strokes in one path: drawn again only when they change. */
const Ink = memo(function Ink({ strokes }: { strokes: readonly number[][] }) {
  const d = useMemo(() => strokes.map(strokePath).join(''), [strokes]);
  return (
    <Path
      d={d}
      fill="none"
      stroke={colors.bordeaux}
      strokeWidth={PEN}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
});

/** A finished drawing. */
export function Drawing({
  strokes,
  size,
  label,
}: {
  strokes: readonly number[][];
  size: number;
  /** Read aloud in place of the drawing. */
  label: string;
}) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[st.sheet, { width: size, height: size }]}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${SHEET.side} ${SHEET.side}`}>
        <Ink strokes={strokes} />
      </Svg>
    </View>
  );
}

/** The sheet to draw on. The page behind it must not scroll while `onPen(true)`. */
export function DrawingPad({
  strokes,
  size,
  onChange,
  onPen,
  onFull,
}: {
  strokes: number[][];
  size: number;
  onChange: (strokes: number[][]) => void;
  onPen: (down: boolean) => void;
  onFull: () => void;
}) {
  const [live, setLive] = useState<number[]>([]);
  // The responder is made once: it reads the latest props here.
  const now = useRef({ strokes, size, onChange, onPen, onFull });
  now.current = { strokes, size, onChange, onPen, onFull };
  const stroke = useRef<number[]>([]);
  const from = useRef({ x: 0, y: 0 });

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => {
        const { strokes, size, onPen, onFull } = now.current;
        if (isFull(strokes)) return onFull();
        const { locationX, locationY } = e.nativeEvent;
        from.current = { x: locationX, y: locationY };
        stroke.current = [toSheet(locationX, size), toSheet(locationY, size)];
        setLive(stroke.current);
        onPen(true);
      },
      // From where the finger landed: a second finger, or leaving the sheet, never jumps.
      onPanResponderMove: (_, g) => {
        const { strokes, size } = now.current;
        if (!stroke.current.length || g.numberActiveTouches > 1) return;
        if (isFull([...strokes, stroke.current])) return;
        const next = addPoint(
          stroke.current,
          toSheet(from.current.x + g.dx, size),
          toSheet(from.current.y + g.dy, size),
        );
        if (next === stroke.current) return;
        stroke.current = next;
        setLive(next);
      },
      onPanResponderRelease: () => end(),
      onPanResponderTerminate: () => end(),
    }),
  ).current;

  function end() {
    const { strokes, onChange, onPen } = now.current;
    if (!stroke.current.length) return;
    onChange([...strokes, stroke.current]);
    stroke.current = [];
    setLive([]);
    onPen(false);
  }

  return (
    <View
      {...pan.panHandlers}
      testID="foglio"
      accessibilityLabel="Il foglio: disegna con un dito"
      style={[st.sheet, { width: size, height: size }]}
    >
      {/* The finger always touches the sheet itself, never a line on it. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${SHEET.side} ${SHEET.side}`}>
          <Ink strokes={strokes} />
          {live.length ? <Ink strokes={[live]} /> : null}
        </Svg>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  sheet: {
    alignSelf: 'center',
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.6)',
  },
});
