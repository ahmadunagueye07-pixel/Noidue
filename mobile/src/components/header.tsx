// Le haut et le bas d'une page, les mêmes partout : un retour rond, le titre à
// gauche, une action au plus ; en bas, un bouton que rien ne recouvre.
import type { Icon } from 'phosphor-react-native';
import { useState, type ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, TOUCH } from '../theme/colors';
import { type } from '../theme/type';
import { CaretLeft } from './icons';
import { Press } from './press';

/** Back, close, settings: one shape for every small way in or out. */
export function RoundButton({
  icon: I,
  label,
  hint,
  dark,
  onPress,
}: {
  icon: Icon;
  /** What it does, for a screen reader. */
  label: string;
  hint?: string;
  /** On a bordeaux page. */
  dark?: boolean;
  onPress: () => void;
}) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      {...(hint ? { accessibilityHint: hint } : {})}
      hitSlop={6}
      onPress={onPress}
      style={[st.round, dark && st.roundDark]}
    >
      <I size={20} color={dark ? colors.cream : colors.bordeaux} />
    </Press>
  );
}

/** The same way in, with a word: « + Aggiungi ». */
export function PillButton({
  icon: I,
  label,
  a11y,
  hint,
  onPress,
}: {
  icon: Icon;
  label: string;
  /** Said in full (« Aggiungi un ricordo »). */
  a11y?: string;
  hint?: string;
  onPress: () => void;
}) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      {...(hint ? { accessibilityHint: hint } : {})}
      onPress={onPress}
      style={st.pill}
    >
      <I size={18} color={colors.bordeaux} />
      <Text style={st.pillText}>{label}</Text>
    </Press>
  );
}

export function PageHeader({
  title,
  over,
  sub,
  onBack,
  action,
  titleStyle,
}: {
  /** Absent while it is still on its way. */
  title?: string | null;
  /** A small line above the title: what this page belongs to. */
  over?: string | null;
  sub?: string | null;
  onBack: () => void;
  action?: ReactNode;
  /** A question as a title has its own size. */
  titleStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View>
      <View style={st.bar}>
        <RoundButton icon={CaretLeft} label="Indietro" onPress={onBack} />
        {action}
      </View>
      {over ? <Text style={st.over}>{over}</Text> : null}
      {title ? (
        <Text accessibilityRole="header" style={[st.title, !over && { marginTop: 18 }, titleStyle]}>
          {title}
        </Text>
      ) : null}
      {sub ? <Text style={st.sub}>{sub}</Text> : null}
    </View>
  );
}

/** What opens a group of cards, with one thing at most beside it. */
export function SectionHead({
  title,
  children,
  style,
}: {
  title: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[st.section, style]}>
      <Text accessibilityRole="header" style={st.sectionTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Does the page go on under its footer? Then the footer shows its edge. */
export function useOverflow() {
  const [room, setRoom] = useState(0);
  const [size, setSize] = useState(0);
  return {
    over: room > 0 && size > room + 1,
    onLayout: (e: LayoutChangeEvent) => setRoom(e.nativeEvent.layout.height),
    onContentSizeChange: (_w: number, h: number) => setSize(h),
  };
}

/** Fixed under the page, with an edge: what passes beneath it is not cut, it goes on. */
export function PageFooter({
  children,
  plain,
}: {
  children: ReactNode;
  /** A page that fits above it: no edge (see `useOverflow`). */
  plain?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        st.footer,
        plain && { borderTopWidth: 0 },
        { paddingBottom: Math.max(insets.bottom, 12) + 4 },
      ]}
    >
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  bar: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  round: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.5)',
  },
  pill: {
    minHeight: TOUCH,
    paddingLeft: 14,
    paddingRight: 18,
    borderRadius: TOUCH / 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.5)',
  },
  pillText: { ...type.textBold, color: colors.bordeaux },
  roundDark: { backgroundColor: 'transparent', borderColor: 'rgba(233,195,192,.45)' },
  over: { ...type.label, marginTop: 18, marginBottom: 4, color: colors.soft },
  title: { ...type.page, color: colors.bordeaux },
  sub: { ...type.body, marginTop: 6, color: colors.soft },
  section: {
    marginTop: 22,
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionTitle: { ...type.title, flexShrink: 1, color: colors.bordeaux },
  footer: {
    paddingTop: 12,
    paddingHorizontal: 24,
    borderTopWidth: 1,
    borderTopColor: 'rgba(201,168,106,.35)',
    backgroundColor: colors.cream,
  },
});
