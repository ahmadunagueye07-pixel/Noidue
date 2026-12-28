// Briques visuelles Noidue, reprises des maquettes (Inizio, Oggi, Domanda).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { colors, off } from '../theme/colors';
import { type } from '../theme/type';
import type { Icon } from 'phosphor-react-native';
import { Press } from './press';

const GOLD_LINE = 'rgba(201,168,106,.55)';

// Web (aperçu) : le contour noir du navigateur laisse place au filet doré.
// « none » existe en CSS mais pas dans les types React Native.
const WEB_NO_OUTLINE = (Platform.OS === 'web'
  ? { outlineStyle: 'none' }
  : {}) as unknown as TextStyle;

// ── Boutons ────────────────────────────────────────────────────────────────

interface ButtonProps {
  label: string;
  /** What a screen reader says, when the label alone is not enough. */
  a11y?: string;
  onPress: () => void;
  icon?: Icon;
  busy?: boolean;
  /** Ce que dit le bouton pendant l'attente (« Invio… 42% »). */
  busyLabel?: string;
  /** Éteint, mais reste touchable (affiche l'indice). */
  dimmed?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Bouton plein terracotta foncé (texte crème, contraste 4,6:1). */
export function PrimaryButton({
  label,
  a11y,
  onPress,
  icon: I,
  busy,
  busyLabel,
  dimmed,
  disabled,
  style,
}: ButtonProps) {
  // At work, it keeps its colour: it has been touched, it answers.
  const isOff = (dimmed || disabled) && !busy;
  const color = isOff ? off.text : colors.cream;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={busy ? (busyLabel ?? 'Un attimo…') : (a11y ?? label)}
      accessibilityState={{ disabled: !!(disabled || dimmed), busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={[s.primary, style, isOff && s.primaryOff]}
    >
      {busy ? <ActivityIndicator color={color} /> : I ? <I size={22} color={color} /> : null}
      <Text style={[s.primaryText, { color }]}>{busy ? (busyLabel ?? 'Un attimo…') : label}</Text>
    </Press>
  );
}

/** Bouton blanc à filet doré (« Ho già un codice »). */
export function OutlineButton({ label, onPress, icon: I, busy, busyLabel, style }: ButtonProps) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={busy ? (busyLabel ?? 'Un attimo…') : label}
      accessibilityState={{ disabled: !!busy, busy: !!busy }}
      disabled={busy}
      onPress={onPress}
      style={[s.outline, style]}
    >
      {busy ? (
        <ActivityIndicator color={colors.bordeaux} />
      ) : I ? (
        <I size={20} color={colors.bordeaux} />
      ) : null}
      <Text style={s.outlineText}>{busy ? (busyLabel ?? 'Un attimo…') : label}</Text>
    </Press>
  );
}

/** Lien-bouton bordeaux sans fond (« Lo facciamo dopo »). */
export function TextButton({ label, onPress, icon: I, dimmed, style }: ButtonProps) {
  const color = dimmed ? off.text : colors.bordeaux;
  return (
    <Pressable
      accessibilityRole="button"
      {...(dimmed ? { accessibilityState: { disabled: true } } : {})}
      onPress={onPress}
      style={({ pressed }) => [
        s.textBtn,
        pressed && { backgroundColor: 'rgba(110,36,52,.06)' },
        style,
      ]}
    >
      {I ? <I size={18} color={color} /> : null}
      <Text style={[s.textBtnText, { color }]}>{label}</Text>
    </Pressable>
  );
}

/** Carte blanche 56 pt, même poids pour Apple et Google. */
export function SocialButton({ label, onPress, icon: I, busy, disabled }: ButtonProps) {
  const color = disabled && !busy ? off.text : colors.ink;
  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={s.social}
    >
      {busy ? <ActivityIndicator color={color} /> : I ? <I size={20} color={color} /> : null}
      <Text style={[s.socialText, { color }]}>{busy ? 'Un attimo…' : label}</Text>
    </Press>
  );
}

// ── Interrupteur ───────────────────────────────────────────────────────────

export function Toggle({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  const x = useRef(new Animated.Value(on ? 18 : 0)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: on ? 18 : 0, duration: 200, useNativeDriver: true }).start();
  }, [on, x]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={() => onChange(!on)}
      hitSlop={8}
      style={s.toggleHit}
    >
      <Knob on={on} x={x} />
    </Pressable>
  );
}

/** Le dessin seul, pour un interrupteur porté par une ligne entière. */
export function Knob({
  on,
  x,
  resting,
}: {
  on: boolean;
  x?: Animated.Value;
  /** Cannot be moved for now. */
  resting?: boolean;
}) {
  return (
    <View style={[s.track, on ? s.trackOn : s.trackOff, on && resting && s.trackRests]}>
      <Animated.View
        style={[
          s.knob,
          on ? s.knobOn : s.knobOff,
          resting && s.knobRests,
          { transform: [{ translateX: x ?? (on ? 18 : 0) }] },
        ]}
      />
    </View>
  );
}

// ── Arche toscane + monogramme ─────────────────────────────────────────────

export function Arch({ width = 232, height = 268 }: { width?: number; height?: number }) {
  const r = width / 2;
  const path = `M0.5 ${height} L0.5 ${r} A${r - 0.5} ${r - 0.5} 0 0 1 ${width - 0.5} ${r} L${width - 0.5} ${height}`;
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width, height }}>
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="arch" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#E9C3C0" stopOpacity={0.45} />
              <Stop offset="0.52" stopColor="#E9C3C0" stopOpacity={0.22} />
              <Stop offset="1" stopColor={colors.cream} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Path d={`${path} Z`} fill="url(#arch)" />
          <Path d={path} fill="none" stroke={GOLD_LINE} strokeWidth={1} />
        </Svg>
        <View
          style={[
            StyleSheet.absoluteFill,
            s.archInner,
            { paddingHorizontal: width * 0.07, paddingBottom: height * 0.09 },
          ]}
        >
          <Monogram width={width - width * 0.14} />
        </View>
      </View>
      <View style={{ width: width + 44, height: 1, backgroundColor: GOLD_LINE }} />
    </View>
  );
}

export function Monogram({ width }: { width: number }) {
  return (
    <Image
      source={require('../assets/monogramme.png')}
      accessibilityLabel="Monogramma Noidue"
      style={{ width, height: (width * 610) / 920 }}
      resizeMode="contain"
    />
  );
}

// ── Textes ─────────────────────────────────────────────────────────────────

export function H1({
  children,
  center,
  style,
}: {
  children: ReactNode;
  center?: boolean;
  style?: object;
}) {
  return (
    <Text accessibilityRole="header" style={[s.h1, center && { textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

export function Lead({
  children,
  center,
  style,
}: {
  children: ReactNode;
  center?: boolean;
  style?: object;
}) {
  return <Text style={[s.lead, center && { textAlign: 'center' }, style]}>{children}</Text>;
}

export function Eyebrow({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[s.eyebrow, style]}>{children}</Text>;
}

// ── Champ de saisie ────────────────────────────────────────────────────────

export function Field({ label, ...input }: { label: string } & TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.soft}
        accessibilityLabel={label}
        {...input}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={[s.input, WEB_NO_OUTLINE, focused && s.inputFocus, input.style]}
      />
    </View>
  );
}

// ── Bandeau d'erreur calme ─────────────────────────────────────────────────

export function Notice({
  icon: I,
  text,
  action,
  onAction,
}: {
  icon?: Icon;
  text: string;
  action?: string;
  /** A promise keeps the button on « Un attimo… » until it settles. */
  onAction?: () => unknown;
}) {
  const [busy, setBusy] = useState(false);
  const press = async () => {
    setBusy(true);
    try {
      await onAction?.();
    } catch {
      // The screen shows its own error.
    } finally {
      setBusy(false);
    }
  };
  return (
    <View accessibilityRole="alert" style={s.notice}>
      {I ? <I size={20} color={colors.bordeaux} /> : null}
      <Text style={s.noticeText}>{text}</Text>
      {action && onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy, disabled: busy }}
          disabled={busy}
          onPress={() => void press()}
          style={s.noticeBtn}
        >
          <Text style={[s.noticeBtnText, busy && { color: colors.soft }]}>
            {busy ? 'Un attimo…' : action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ── Pastille ronde avec icône (promesses, états d'erreur) ──────────────────

export function IconBubble({
  icon: I,
  size = 44,
  color = colors.bordeaux,
  bg = 'rgba(233,195,192,.35)',
}: {
  icon: Icon;
  size?: number;
  color?: string;
  bg?: string;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <I size={size >= 56 ? 26 : 22} color={color} />
    </View>
  );
}

export const s = StyleSheet.create({
  primary: {
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 28,
    backgroundColor: colors.terracottaText,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: colors.terracotta,
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  primaryOff: { backgroundColor: off.fill, shadowOpacity: 0, elevation: 0 },
  primaryText: { ...type.button, flexShrink: 1, textAlign: 'center' },
  outline: {
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.6)',
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  outlineText: { ...type.bodyBold, flexShrink: 1, textAlign: 'center', color: colors.bordeaux },
  textBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  textBtnText: { ...type.textBold, flexShrink: 1, textAlign: 'center' },
  social: {
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  socialText: { ...type.bodyBold, flexShrink: 1, textAlign: 'center' },
  toggleHit: { width: 52, height: 48, alignItems: 'flex-end', justifyContent: 'center' },
  track: { width: 46, height: 28, borderRadius: 14 },
  trackOn: { backgroundColor: colors.terracotta },
  trackOff: { borderWidth: 1.5, borderColor: colors.soft },
  trackRests: { backgroundColor: off.fill },
  knob: { position: 'absolute', top: 3, left: 3, width: 22, height: 22, borderRadius: 11 },
  knobOn: {
    backgroundColor: colors.white,
    shadowColor: colors.ink,
    shadowOpacity: 0.22,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  knobOff: { backgroundColor: colors.soft, top: 1.5, left: 1.5 },
  knobRests: { backgroundColor: '#B8A99C' },
  archInner: { alignItems: 'center', justifyContent: 'flex-end' },
  h1: { ...type.hero, color: colors.bordeaux },
  lead: { ...type.lead, color: colors.soft, marginTop: 12 },
  eyebrow: { ...type.label, color: colors.soft },
  fieldLabel: { ...type.smallStrong, color: colors.inkSoft },
  input: {
    ...type.input,
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: GOLD_LINE,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    color: colors.ink,
  },
  inputFocus: { borderColor: colors.terracotta },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingRight: 10,
    paddingLeft: 14,
    borderRadius: 16,
    backgroundColor: colors.creamWarm,
    borderWidth: 1,
    borderColor: 'rgba(110,36,52,.14)',
  },
  noticeText: { ...type.text, flex: 1, color: colors.bordeaux },
  noticeBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(110,36,52,.3)',
    backgroundColor: colors.white,
    justifyContent: 'center',
  },
  noticeBtnText: { ...type.textBold, color: colors.bordeaux },
});
