// Impostazioni (maquette 08) : cartes blanches à filet doré, lignes de 60 pt,
// interrupteurs terracotta. L'écran rend ; les textes vivent dans lib/impostazioni.ts.
import type { Icon } from 'phosphor-react-native';
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { photoLink } from '../lib/impostazioni';
import { colors } from '../theme/colors';
import { type } from '../theme/type';
import { Avatar, useProfilePhoto } from './avatar';
import { Camera, CaretRight, Check } from './icons';
import { Knob, TextButton } from './ui';

const GOLD = 'rgba(201,168,106,.4)';
const DIVIDER = 'rgba(201,168,106,.3)';

/**
 * The two rounds (profile photos, or initials), the names, the couple's
 * story line, and the way to my own photo (`onPhoto`, when photos are on).
 */
export function CoupleCard({
  me,
  partner,
  line,
  onPhoto,
}: {
  me: string;
  partner: string | null;
  line: string | null;
  onPhoto?: (() => void) | undefined;
}) {
  const mine = useProfilePhoto('me');
  const { fontScale } = useWindowDimensions();
  // Larger text: the names take the whole width, under the two faces.
  const stacked = fontScale > 1.15;
  return (
    <View style={[st.card, st.coupleCard, stacked && st.coupleStacked]}>
      <View style={st.avatars}>
        {onPhoto ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={mine ? 'La tua foto del profilo' : 'La tua iniziale'}
            accessibilityHint={photoLink(!!mine)}
            hitSlop={8}
            onPress={onPhoto}
          >
            <Avatar name={me} who="me" size={44} />
          </Pressable>
        ) : (
          <Avatar name={me} who="me" size={44} />
        )}
        {partner !== null ? (
          <Avatar name={partner} who="partner" size={44} style={st.second} />
        ) : null}
      </View>
      <View style={stacked ? null : { flex: 1, minWidth: 0 }}>
        <Text style={st.coupleNames}>{partner !== null ? `${me} & ${partner}` : me}</Text>
        {/* The city on its own line: beside the faces, both rarely fit on one. */}
        {line ? <Text style={st.coupleLine}>{line.replace(' · ', '\n')}</Text> : null}
        {onPhoto ? (
          <TextButton
            label={photoLink(!!mine)}
            icon={Camera}
            onPress={onPhoto}
            style={st.photoLink}
          />
        ) : null}
      </View>
    </View>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return (
    <Text style={st.section} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function SettingsCard({ children }: { children: ReactNode }) {
  return <View style={[st.card, { paddingHorizontal: 16 }]}>{children}</View>;
}

function RowKnob({ on, resting }: { on: boolean; resting: boolean }) {
  const x = useRef(new Animated.Value(on ? 18 : 0)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: on ? 18 : 0, duration: 250, useNativeDriver: true }).start();
  }, [on, x]);
  return <Knob on={on} x={x} resting={resting} />;
}

/**
 * One line of a card. With `switchOn` the whole line is the switch (bigger
 * target than the knob alone); with `onPress` it is a button.
 */
export function SettingsRow({
  icon: I,
  title,
  sub,
  divider,
  tone = 'ink',
  value,
  caret,
  expanded,
  switchOn,
  disabled,
  onPress,
}: {
  icon: Icon;
  title: string;
  sub?: string | null;
  /** Thin gold line above (every row but the first of a card). */
  divider?: boolean;
  tone?: 'ink' | 'bordeaux';
  value?: string;
  caret?: boolean;
  /** For a row that opens choices below it. */
  expanded?: boolean;
  switchOn?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const isSwitch = switchOn !== undefined;
  const body = (
    <>
      <I size={22} color={disabled ? colors.soft : colors.bordeaux} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={[
            st.rowTitle,
            tone === 'bordeaux' && { color: colors.bordeaux },
            disabled && { color: colors.soft },
          ]}
        >
          {title}
        </Text>
        {sub ? <Text style={st.rowSub}>{sub}</Text> : null}
      </View>
      {value ? <Text style={st.rowValue}>{value}</Text> : null}
      {caret ? (
        <CaretRight
          size={16}
          color={colors.bordeaux}
          style={expanded ? { transform: [{ rotate: '90deg' }] } : undefined}
        />
      ) : null}
      {isSwitch ? <RowKnob on={!!switchOn} resting={!!disabled} /> : null}
    </>
  );
  const style = [st.row, divider && st.divider];
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable
      accessibilityRole={isSwitch ? 'switch' : 'button'}
      accessibilityLabel={sub ? `${title}. ${sub}` : title}
      accessibilityState={{
        disabled: !!disabled,
        ...(isSwitch ? { checked: !!switchOn } : {}),
        ...(expanded !== undefined ? { expanded } : {}),
      }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [...style, pressed && st.pressedRow]}
    >
      {body}
    </Pressable>
  );
}

/** Times as round chips (« 20:00 · 20:30 · 21:00 · 21:30 »). */
export function TimeChips({
  times,
  current,
  onPick,
  label,
  disabled,
}: {
  times: string[];
  current: string | null;
  onPick: (t: string) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <View style={st.chips} accessibilityLabel={label}>
      {times.map((t) => {
        const on = t === current;
        return (
          <Pressable
            key={t}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${t}`}
            accessibilityState={{ selected: on, disabled: !!disabled }}
            disabled={disabled}
            onPress={() => onPick(t)}
            style={({ pressed }) => [
              st.chip,
              on ? st.chipOn : st.chipOff,
              pressed && !on && st.pressedSoft,
            ]}
          >
            <Text style={[st.chipText, { color: on ? colors.cream : colors.bordeaux }]}>{t}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** « Ho capito: non si può annullare. » */
export function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={st.check}
    >
      <View style={[st.box, checked ? st.boxOn : st.boxOff]}>
        {checked ? <Check size={16} color={colors.cream} weight="bold" /> : null}
      </View>
      <Text style={st.checkLabel}>{label}</Text>
    </Pressable>
  );
}

/** A quiet link inside a sheet (« Scarica prima i vostri ricordi »). */
export function SheetLink({
  icon: I,
  label,
  onPress,
  busy,
}: {
  icon: Icon;
  label: string;
  onPress: () => void;
  busy?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: !!busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [st.sheetLink, pressed && st.pressedSoft]}
    >
      <I size={20} color={busy ? colors.soft : colors.bordeaux} />
      <Text style={[st.sheetLinkText, busy && { color: colors.soft }]}>
        {busy ? 'Un attimo…' : label}
      </Text>
    </Pressable>
  );
}

export function SettingsFooter({
  version,
  onPrivacy,
  onTerms,
}: {
  version: string;
  onPrivacy: () => void;
  onTerms: () => void;
}) {
  return (
    <View style={{ marginTop: 26, alignItems: 'center' }}>
      <Text style={st.footerTitle}>Noi due, una storia</Text>
      <Text style={st.footerLine}>{`Versione ${version}`}</Text>
      <View style={st.legal}>
        <Pressable accessibilityRole="link" onPress={onPrivacy} style={st.legalLink}>
          <Text style={st.legalText}>Privacy</Text>
        </Pressable>
        <Text style={st.footerLine}>·</Text>
        <Pressable accessibilityRole="link" onPress={onTerms} style={st.legalLink}>
          <Text style={st.legalText}>Termini</Text>
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  pressedSoft: { backgroundColor: 'rgba(110,36,52,.06)' },
  card: {
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: GOLD,
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  coupleCard: { marginTop: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  coupleStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  avatars: { flexDirection: 'row' },
  // Lined up with the names: the button keeps its 48 pt height and padding.
  photoLink: { alignSelf: 'flex-start', marginLeft: -16, marginTop: 2, marginBottom: -8 },
  second: { marginLeft: -10, borderWidth: 2, borderColor: colors.white },
  coupleNames: { ...type.card, color: colors.bordeaux },
  coupleLine: { ...type.small, marginTop: 2, color: colors.soft },
  section: {
    ...type.label,
    marginTop: 24,
    marginBottom: 8,
    marginHorizontal: 4,
    color: colors.bordeaux,
  },
  row: {
    minHeight: 64,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  divider: { borderTopWidth: 1, borderTopColor: DIVIDER },
  pressedRow: { opacity: 0.7 },
  rowTitle: { ...type.bodyBold, color: colors.ink },
  rowSub: { ...type.small, marginTop: 2, color: colors.soft },
  rowValue: { ...type.bodyBold, color: colors.bordeaux },
  chips: { flexDirection: 'row', gap: 8, paddingBottom: 14 },
  chip: {
    flex: 1,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.bordeaux, borderColor: colors.bordeaux },
  chipOff: { backgroundColor: colors.white, borderColor: 'rgba(201,168,106,.55)' },
  chipText: { ...type.textStrong },
  check: { marginTop: 14, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.bordeaux, borderColor: colors.bordeaux },
  boxOff: { backgroundColor: colors.white, borderColor: colors.soft },
  checkLabel: { ...type.textStrong, flex: 1, color: colors.ink },
  sheetLink: {
    marginTop: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sheetLinkText: { ...type.textBold, flex: 1, color: colors.bordeaux },
  footerTitle: { ...type.quote, color: colors.bordeaux },
  footerLine: { ...type.small, marginTop: 2, color: colors.soft },
  legal: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 4 },
  legalLink: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  legalText: { ...type.smallStrong, color: colors.bordeaux, textDecorationLine: 'underline' },
});
