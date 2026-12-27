// Une carte de lignes : une icône, deux textes, un chevron. Elle range les
// portes secondaires d'un écran au même endroit, avec le même poids.
import type { Icon } from 'phosphor-react-native';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { CaretRight } from './icons';

const TINTS = {
  rose: 'rgba(233,195,192,.4)',
  sage: 'rgba(126,143,110,.17)',
  gold: 'rgba(201,168,106,.2)',
} as const;

export function RowCard({ children, style }: { children: ReactNode; style?: object }) {
  const rows = Children.toArray(children);
  return (
    <View style={[styles.card, style]}>
      {rows.map((row, i) => (
        <View key={i}>
          {i > 0 ? <View style={styles.rule} /> : null}
          {row}
        </View>
      ))}
    </View>
  );
}

export function Row({
  icon: I,
  tint = 'rose',
  label,
  title,
  line,
  hint,
  aside,
  said,
  onPress,
}: {
  icon: Icon;
  tint?: keyof typeof TINTS;
  /** Small uppercase line above the title. */
  label?: string;
  title: string;
  line?: string | null;
  /** What a touch does, for a screen reader. */
  hint?: string;
  /** Something small at the end of the row, and how a screen reader says it. */
  aside?: ReactNode;
  said?: string | undefined;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, title, line, said]
        .filter(Boolean)
        .join('. ')
        .replace(/([?.…])\. /g, '$1 ')}
      {...(hint ? { accessibilityHint: hint } : {})}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.bubble, { backgroundColor: TINTS[tint] }]}>
        <I size={22} color={colors.bordeaux} />
      </View>
      <View style={{ flex: 1 }}>
        {label ? <Text style={styles.label}>{label}</Text> : null}
        <Text style={styles.title} numberOfLines={3}>
          {title}
        </Text>
        {line ? (
          <Text style={styles.line} numberOfLines={3}>
            {line}
          </Text>
        ) : null}
      </View>
      {aside}
      <CaretRight size={16} color={colors.bordeaux} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    overflow: 'hidden',
  },
  rule: { marginLeft: 72, height: 1, backgroundColor: 'rgba(201,168,106,.28)' },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  pressed: { backgroundColor: 'rgba(196,102,59,.08)' },
  bubble: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    marginBottom: 2,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.soft,
  },
  title: { fontFamily: 'Nunito_800ExtraBold', fontSize: 16, lineHeight: 21, color: colors.ink },
  line: {
    marginTop: 1,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 19,
    color: colors.soft,
  },
});
