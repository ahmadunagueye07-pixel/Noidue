// What a screen shows before its first answer: its own shape, breathing.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Text, View, type ViewStyle } from 'react-native';
import { colors } from '../theme/colors';
import { type } from '../theme/type';
import { useReducedMotion } from './motion';

/** Past this, a loading screen says why it is still loading. */
const SLOW_MS = 5_000;

/** Its place is kept from the start: nothing moves when the words appear. */
export function SlowNote() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(id);
  }, []);
  return (
    <Text
      accessibilityLiveRegion="polite"
      style={{
        ...type.text,
        minHeight: type.text.lineHeight,
        textAlign: 'center',
        color: colors.soft,
      }}
    >
      {slow ? "La connessione è un po' lenta: ancora un attimo." : ''}
    </Text>
  );
}

export function Pulse({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const o = useRef(new Animated.Value(0.5)).current;
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) {
      o.setValue(0.75);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(o, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [o, reduce]);
  return (
    <View>
      <SlowNote />
      <Animated.View
        accessibilityLabel="Caricamento"
        accessibilityRole="progressbar"
        style={[{ opacity: o }, style]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

export function Bone({
  h,
  w,
  r,
  style,
}: {
  h: number;
  w?: number | `${number}%`;
  r?: number;
  style?: ViewStyle;
}) {
  return (
    <View
      style={[
        { height: h, borderRadius: r ?? h / 2, backgroundColor: 'rgba(107,94,87,.14)' },
        w === undefined ? { alignSelf: 'stretch' } : { width: w },
        style,
      ]}
    />
  );
}

/** Oggi: the evening's card with its heart, then the doors of the day. */
export function OggiSkeleton() {
  return (
    <Pulse>
      <Bone h={480} r={28} />
      <Bone h={24} w={150} style={{ marginTop: 34 }} />
      <Bone h={320} r={20} style={{ marginTop: 16 }} />
    </Pulse>
  );
}

/** Domanda: the three steps, the question, the box to write in, the button. */
export function DomandaSkeleton() {
  return (
    <Pulse>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[0, 1, 2].map((i) => (
          <Bone key={i} h={4} style={{ flex: 1 }} />
        ))}
      </View>
      <Bone h={28} r={8} style={{ marginTop: 44 }} />
      <Bone h={28} r={8} w="72%" style={{ marginTop: 10 }} />
      <Bone h={14} w="86%" style={{ marginTop: 18 }} />
      <Bone h={140} r={20} style={{ marginTop: 32 }} />
      <Bone h={56} style={{ marginTop: 14 }} />
    </Pulse>
  );
}

/** Giochi: the moods, tonight's game, the week's challenge, the grid. */
export function GiochiSkeleton() {
  return (
    <Pulse style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 8, overflow: 'hidden' }}>
        {[74, 70, 112, 98].map((w) => (
          <Bone key={w} h={44} w={w} />
        ))}
      </View>
      <Bone h={186} r={28} />
      <Bone h={214} r={20} />
      <Bone h={24} w={170} style={{ marginTop: 18, marginBottom: 2 }} />
      {[0, 1].map((i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12 }}>
          <Bone h={136} r={20} style={{ flex: 1 }} />
          <Bone h={136} r={20} style={{ flex: 1 }} />
        </View>
      ))}
    </Pulse>
  );
}

/** Noi: the two faces, your names, the weather, the week, then the first project. */
export function NoiSkeleton() {
  return (
    <Pulse>
      <View style={{ flexDirection: 'row' }}>
        <Bone h={60} w={60} />
        <Bone h={60} w={60} style={{ marginLeft: -16 }} />
      </View>
      <Bone h={28} r={8} w="66%" style={{ marginTop: 14 }} />
      <Bone h={14} w="80%" style={{ marginTop: 18 }} />
      <Bone h={300} r={28} style={{ marginTop: 40 }} />
      <Bone h={150} r={20} style={{ marginTop: 12 }} />
      <Bone h={24} w={170} style={{ marginTop: 36 }} />
      <Bone h={136} r={20} style={{ marginTop: 18 }} />
    </Pulse>
  );
}

/** I vostri cuori: two months of round shapes, where the hearts will be. */
export function CuoriSkeleton({ width }: { width: number }) {
  return (
    <Pulse style={{ marginTop: 20, gap: 14 }}>
      {[0, 1].map((month) => (
        <View key={month} style={{ gap: 10 }}>
          <Bone h={14} w={84} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[0, 1, 2].map((i) => (
              <Bone key={i} h={width} w={width} />
            ))}
          </View>
        </View>
      ))}
    </Pulse>
  );
}
