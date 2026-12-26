// Le pavé du code (maquette Impostazioni, « Il tuo codice ») : cadenas,
// titre, quatre points, une ligne d'aide, douze touches rondes. Pas de clavier
// du système : rien à mémoriser, rien à coller. Un code faux ne vibre ni ne
// tremble : les points passent en creux et la ligne le dit, avec calme.
import { useEffect, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Backspace, LockSimple } from '../components/icons';
import { PIN_LENGTH } from '../lib/pin';
import { colors } from '../theme/colors';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

/** Small phones (iPhone SE): smaller keys, so the whole pad fits without scrolling. */
export function useCompact(): boolean {
  return useWindowDimensions().height < 720;
}

export function PinScreen({
  title,
  sub,
  length,
  error,
  notice,
  disabled,
  onDigit,
  onDelete,
  onCancel,
  footer,
}: {
  title: string;
  sub?: string | null;
  /** Digits typed so far. */
  length: number;
  /** The last code was wrong: the dots go hollow, bordeaux. */
  error: boolean;
  notice: string | null;
  /** A pause, or the code being checked: the keys rest. */
  disabled: boolean;
  onDigit: (d: string) => void;
  onDelete: () => void;
  /** Setup and « turn the lock off »: a way back, top left. */
  onCancel?: () => void;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const compact = useCompact();
  const key = compact ? 64 : 72;

  // VoiceOver reads a new line by itself only when told; TalkBack follows the live region.
  useEffect(() => {
    if (notice && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(notice);
  }, [notice]);

  return (
    <ScrollView
      bounces={false}
      contentContainerStyle={[
        st.screen,
        { paddingTop: insets.top + (compact ? 20 : 56), paddingBottom: insets.bottom + 20 },
      ]}
    >
      {onCancel ? (
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          hitSlop={4}
          style={({ pressed }) => [
            st.cancel,
            { top: insets.top + 4 },
            pressed && { backgroundColor: 'rgba(110,36,52,.06)' },
          ]}
        >
          <Text style={st.cancelText}>Annulla</Text>
        </Pressable>
      ) : null}
      <LockSimple size={28} color={colors.bordeaux} />
      <Text accessibilityRole="header" style={st.title}>
        {title}
      </Text>
      {sub ? <Text style={st.sub}>{sub}</Text> : null}
      <View
        accessible
        accessibilityLabel={`Cifre inserite: ${length} di ${PIN_LENGTH}`}
        style={[st.dots, { marginTop: sub ? 18 : 22 }]}
      >
        {Array.from({ length: PIN_LENGTH }, (_, i) => {
          const filled = !error && i < length;
          return (
            <View
              key={i}
              style={[
                st.dot,
                {
                  borderColor: error || filled ? colors.bordeaux : colors.soft,
                  backgroundColor: filled ? colors.bordeaux : 'transparent',
                },
              ]}
            />
          );
        })}
      </View>
      <Text
        accessibilityLiveRegion="polite"
        accessibilityRole={notice ? 'alert' : undefined}
        style={st.notice}
      >
        {notice ?? ''}
      </Text>
      <View
        style={[
          st.keys,
          {
            width: key * 3 + (compact ? 24 : 28) * 2,
            columnGap: compact ? 24 : 28,
            rowGap: compact ? 12 : 16,
            marginTop: compact ? 12 : 18,
          },
        ]}
      >
        {KEYS.map((k, i) =>
          k === '' ? (
            <View key={i} style={{ width: key, height: key }} />
          ) : k === 'del' ? (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel="Cancella"
              accessibilityState={{ disabled: disabled || length === 0 }}
              disabled={disabled || length === 0}
              onPress={onDelete}
              style={({ pressed }) => [
                st.key,
                st.del,
                { width: key, height: key, borderRadius: key / 2 },
                pressed && st.pressed,
              ]}
            >
              <Backspace size={26} color={colors.bordeaux} />
            </Pressable>
          ) : (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={k}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() => onDigit(k)}
              style={({ pressed }) => [
                st.key,
                st.digit,
                { width: key, height: key, borderRadius: key / 2 },
                disabled && { opacity: 0.4 },
                pressed && st.pressed,
              ]}
            >
              <Text maxFontSizeMultiplier={1.2} style={st.digitText}>
                {k}
              </Text>
            </Pressable>
          ),
        )}
      </View>
      {footer ? <View style={st.footer}>{footer}</View> : null}
    </ScrollView>
  );
}

/** The quiet links under the pad (« Usa Face ID », « Codice dimenticato? »). */
export function PadLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [st.link, pressed && { backgroundColor: 'rgba(110,36,52,.06)' }]}
    >
      <Text style={st.linkText}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  screen: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24 },
  cancel: {
    position: 'absolute',
    left: 12,
    height: 48,
    paddingHorizontal: 12,
    borderRadius: 24,
    justifyContent: 'center',
  },
  cancelText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
  title: {
    marginTop: 14,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 30,
    lineHeight: 33,
    color: colors.bordeaux,
    textAlign: 'center',
  },
  sub: {
    marginTop: 8,
    maxWidth: 320,
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    lineHeight: 22,
    color: colors.soft,
    textAlign: 'center',
  },
  dots: { flexDirection: 'row', gap: 18 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5 },
  notice: {
    marginTop: 14,
    minHeight: 20,
    maxWidth: 320,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.bordeaux,
    textAlign: 'center',
  },
  keys: { flexDirection: 'row', flexWrap: 'wrap' },
  key: { alignItems: 'center', justifyContent: 'center' },
  digit: {
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.5)',
    backgroundColor: colors.white,
  },
  del: { backgroundColor: 'transparent' },
  pressed: { backgroundColor: 'rgba(196,102,59,.08)' },
  // Lining figures: in Cormorant the default « 1 » reads as an « I », the « 0 » as an « o ».
  digitText: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 30,
    color: colors.bordeaux,
    fontVariant: ['lining-nums'],
  },
  footer: {
    marginTop: 'auto',
    paddingTop: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  link: { height: 48, paddingHorizontal: 14, borderRadius: 24, justifyContent: 'center' },
  linkText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
});
