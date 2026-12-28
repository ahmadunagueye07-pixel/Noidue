// Les trois pas du rituel, en une barre légère : où l'on en est, ce soir. Sur
// Oggi, un pas s'ouvre d'un toucher ; sur Domanda, la barre dit seulement où l'on est.
import { StyleSheet, Text, View } from 'react-native';
import type { RitualStep, RitualStepState, RitualView } from '../lib/rituale';
import { colors, TOUCH } from '../theme/colors';
import { font, type } from '../theme/type';
import { Check, LockSimple } from './icons';
import { Press } from './press';

const SAID: Record<RitualStepState, string> = {
  done: 'fatto',
  now: 'adesso',
  sealed: 'sigillata',
  next: 'dopo',
};

const TONES = {
  /** On the bordeaux card. */
  dark: {
    bar: {
      done: colors.goldLight,
      now: colors.cream,
      sealed: colors.goldLight,
      next: 'rgba(233,195,192,.32)',
    },
    text: { done: colors.rose, now: colors.cream, sealed: colors.cream, next: colors.rose },
    mark: colors.goldLight,
  },
  /** On a cream page. */
  light: {
    bar: {
      done: colors.gold,
      now: colors.terracotta,
      sealed: colors.gold,
      next: 'rgba(107,94,87,.2)',
    },
    text: { done: colors.soft, now: colors.bordeaux, sealed: colors.bordeaux, next: colors.soft },
    mark: colors.bordeaux,
  },
} as const;

export function RitualSteps({
  steps,
  tone,
  onStep,
}: {
  steps: RitualView['steps'];
  tone: keyof typeof TONES;
  /** Absent: the bar is only read. */
  onStep?: (step: RitualStep) => void;
}) {
  const t = TONES[tone];
  const at = steps.findIndex((s) => s.state === 'now' || s.state === 'sealed');
  const cells = steps.map(({ key, label, state }) => {
    const Mark = state === 'done' ? Check : state === 'sealed' ? LockSimple : null;
    const inside = (
      <>
        <View style={[st.bar, { backgroundColor: t.bar[state] }]} />
        <View style={st.line}>
          {Mark ? <Mark size={12} color={t.mark} weight="bold" /> : null}
          <Text
            style={[
              st.label,
              { color: t.text[state] },
              (state === 'now' || state === 'sealed') && { fontFamily: font.bold },
            ]}
          >
            {label}
          </Text>
        </View>
      </>
    );
    return onStep ? (
      <Press
        key={key}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${SAID[state]}`}
        onPress={() => onStep(key)}
        style={st.cell}
      >
        {inside}
      </Press>
    ) : (
      <View key={key} style={st.cell}>
        {inside}
      </View>
    );
  });
  return onStep ? (
    <View style={st.row}>{cells}</View>
  ) : (
    <View
      accessible
      accessibilityLabel={
        at < 0
          ? 'Il rituale di stasera, completo'
          : `Il rituale, passo ${at + 1} di ${steps.length}: ${steps[at]!.label}`
      }
      style={st.row}
    >
      {cells}
    </View>
  );
}

const st = StyleSheet.create({
  // On the smallest phone, « ✓ Domanda » still holds on one line.
  row: { flexDirection: 'row', gap: 6 },
  cell: { flex: 1, minHeight: TOUCH, paddingTop: 10, gap: 8 },
  bar: { height: 4, borderRadius: 2 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 3 },
  label: { ...type.meta },
});
