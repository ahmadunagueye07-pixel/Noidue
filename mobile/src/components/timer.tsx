// Un compte à rebours calme : il prévient, il ne ferme jamais rien.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { buzz } from '../lib/haptics';
import { clock } from '../lib/partita';
import { colors } from '../theme/colors';
import { Timer } from './icons';
import { OutlineButton } from './ui';

/** Counts on the clock: still right after a call, or the phone locked meanwhile. */
export function useTimer(seconds: number) {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(seconds);
  const running = endsAt !== null;
  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => {
      const next = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setLeft(next);
      if (next > 0) return;
      setEndsAt(null);
      buzz();
    }, 250);
    return () => clearInterval(id);
  }, [endsAt]);
  const start = () => {
    setLeft(seconds);
    setEndsAt(Date.now() + seconds * 1000);
  };
  return { left, running, over: left === 0, start };
}

/** The time left, in a small pill. */
export function TimerPill({ text }: { text: string }) {
  return (
    <View style={st.pill}>
      <Timer size={16} color={colors.bordeaux} />
      <Text style={st.pillText}>{text}</Text>
    </View>
  );
}

const howLong = (s: number) =>
  s < 60 ? `${s} secondi` : s === 60 ? 'un minuto' : `${Math.round(s / 60)} minuti`;

/** On a card: « Fai partire un minuto », then the time left, then a quiet word. */
export function CardTimer({ seconds }: { seconds: number }) {
  const t = useTimer(seconds);
  const said = useRef(false);
  if (t.over) said.current = true;
  if (t.running)
    return (
      <View accessibilityRole="timer" accessibilityLabel={`${t.left} secondi`} style={st.big}>
        <Text style={st.bigText}>{clock(t.left)}</Text>
      </View>
    );
  return (
    <View style={{ marginTop: 22, gap: 12 }}>
      {said.current ? (
        <Text accessibilityLiveRegion="polite" style={st.over}>
          Tempo. Restate così quanto volete.
        </Text>
      ) : null}
      <OutlineButton
        label={said.current ? 'Ancora' : `Fai partire ${howLong(seconds)}`}
        onPress={t.start}
      />
    </View>
  );
}

const st = StyleSheet.create({
  pill: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(233,195,192,.35)',
  },
  pillText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, color: colors.bordeaux },
  big: { marginTop: 22, height: 80, alignItems: 'center', justifyContent: 'center' },
  bigText: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 64,
    lineHeight: 72,
    color: colors.terracottaText,
    fontVariant: ['tabular-nums'],
  },
  over: {
    textAlign: 'center',
    fontFamily: 'Nunito_700Bold',
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
});
