// Impostazioni (maquette 08) : cartes blanches à filet doré, lignes de 60 pt,
// interrupteurs terracotta. L'écran rend ; les textes vivent dans lib/impostazioni.ts.
import type { Icon } from 'phosphor-react-native';
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { photoLink } from '../lib/impostazioni';
import { colors } from '../theme/colors';
import { FaceImage, useProfilePhoto, type Who } from './avatar';
import { Camera, CaretLeft, CaretRight, Check } from './icons';
import { Knob, TextButton } from './ui';

const GOLD = 'rgba(201,168,106,.4)';
const DIVIDER = 'rgba(201,168,106,.3)';

export function BackLink({
  label,
  onPress,
  a11y = `Torna a ${label}`,
}: {
  label: string;
  onPress: () => void;
  a11y?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => [st.back, pressed && st.pressedSoft]}
    >
      <CaretLeft size={22} color={colors.bordeaux} />
      <Text style={st.backText}>{label}</Text>
    </Pressable>
  );
}

export function PageTitle({ children }: { children: string }) {
  return (
    <Text style={st.pageTitle} accessibilityRole="header">
      {children}
    </Text>
  );
}

function Initial({ name, who, second }: { name: string; who: Who; second?: boolean }) {
  const photo = useProfilePhoto(who);
  return (
    <View style={[st.avatar, second ? st.avatarSecond : st.avatarFirst]}>
      <Text style={st.avatarText}>{(name.trim()[0] ?? '·').toUpperCase()}</Text>
      <FaceImage photo={photo} />
    </View>
  );
}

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
  return (
    <View style={[st.card, st.coupleCard]}>
      <View style={st.avatars}>
        {onPhoto ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={mine ? 'La tua foto del profilo' : 'La tua iniziale'}
            accessibilityHint={photoLink(!!mine)}
            hitSlop={8}
            onPress={onPhoto}
          >
            <Initial name={me} who="me" />
          </Pressable>
        ) : (
          <Initial name={me} who="me" />
        )}
        {partner !== null ? <Initial name={partner} who="partner" second /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.coupleNames} numberOfLines={2}>
          {partner !== null ? `${me} & ${partner}` : me}
        </Text>
        {line ? <Text style={st.coupleLine}>{line}</Text> : null}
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

function RowKnob({ on }: { on: boolean }) {
  const x = useRef(new Animated.Value(on ? 18 : 0)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: on ? 18 : 0, duration: 250, useNativeDriver: true }).start();
  }, [on, x]);
  return <Knob on={on} x={x} />;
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
      <I size={22} color={colors.bordeaux} style={disabled ? st.dim : undefined} />
      <View style={[{ flex: 1, minWidth: 0 }, disabled && st.dim]}>
        <Text style={[st.rowTitle, tone === 'bordeaux' && { color: colors.bordeaux }]}>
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
      {isSwitch ? (
        <View style={disabled ? st.dim : undefined}>
          <RowKnob on={!!switchOn} />
        </View>
      ) : null}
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
              pressed && !on && { backgroundColor: 'rgba(196,102,59,.08)' },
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
      style={({ pressed }) => [st.sheetLink, pressed && st.pressedSoft, busy && st.dim]}
    >
      <I size={20} color={colors.bordeaux} />
      <Text style={st.sheetLinkText}>{busy ? 'Un attimo…' : label}</Text>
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
  back: {
    alignSelf: 'flex-start',
    height: 48,
    marginLeft: -12,
    paddingLeft: 8,
    paddingRight: 12,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  backText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
  pressedSoft: { backgroundColor: 'rgba(110,36,52,.06)' },
  pageTitle: {
    marginTop: 6,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 34,
    lineHeight: 37,
    color: colors.bordeaux,
  },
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
  avatars: { flexDirection: 'row' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Lined up with the names: the button keeps its 48 pt height and padding.
  photoLink: { alignSelf: 'flex-start', marginLeft: -16, marginTop: 2, marginBottom: -8 },
  avatarFirst: { backgroundColor: colors.terracottaText },
  avatarSecond: {
    marginLeft: -10,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: colors.bordeaux,
  },
  avatarText: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 21, color: colors.cream },
  coupleNames: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 24,
    lineHeight: 27,
    color: colors.bordeaux,
  },
  coupleLine: { marginTop: 2, fontFamily: 'Nunito_400Regular', fontSize: 13, color: colors.soft },
  section: {
    marginTop: 24,
    marginBottom: 8,
    marginHorizontal: 4,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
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
  dim: { opacity: 0.45 },
  rowTitle: { fontFamily: 'Nunito_700Bold', fontSize: 16, color: colors.ink },
  rowSub: {
    marginTop: 2,
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.soft,
  },
  rowValue: { fontFamily: 'Nunito_800ExtraBold', fontSize: 16, color: colors.bordeaux },
  chips: { flexDirection: 'row', gap: 8, paddingBottom: 14 },
  chip: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.terracottaText, borderColor: colors.terracottaText },
  chipOff: { backgroundColor: colors.white, borderColor: 'rgba(201,168,106,.55)' },
  chipText: { fontFamily: 'Nunito_700Bold', fontSize: 15 },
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
  checkLabel: { flex: 1, fontFamily: 'Nunito_700Bold', fontSize: 15, color: colors.ink },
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
  sheetLinkText: { flex: 1, fontFamily: 'Nunito_700Bold', fontSize: 15, color: colors.bordeaux },
  footerTitle: {
    fontFamily: 'CormorantGaramond_600SemiBold_Italic',
    fontSize: 18,
    color: colors.bordeaux,
  },
  footerLine: { marginTop: 2, fontFamily: 'Nunito_400Regular', fontSize: 13, color: colors.soft },
  legal: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 4 },
  legalLink: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  legalText: {
    fontFamily: 'Nunito_700Bold',
    fontSize: 13,
    color: colors.bordeaux,
    textDecorationLine: 'underline',
  },
});
