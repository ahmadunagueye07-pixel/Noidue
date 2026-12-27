// Feuille qui monte du bas (maquettes Oggi, Noi, Impostazioni) : titre,
// croix 48 pt, fond qui ferme. Le clavier ne cache jamais le bouton.
import { useRef, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { X } from './icons';
import { useSheetAnimation } from './motion';

export function Sheet({
  open,
  onClose,
  title,
  label,
  keep,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Small uppercase line above the title (e.g. « Il rituale · 1 di 3 »). */
  label?: string;
  /** How far down is what must stay in sight when the keyboard takes its share. */
  keep?: () => number | null;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const animation = useSheetAnimation();
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    <Modal visible={open} transparent animationType={animation} onRequestClose={onClose}>
      {/* Edge to edge, Android no longer shrinks the window either: same rule as iOS. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Pressable
          style={sheet.scrim}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Chiudi"
        />
        <View accessibilityViewIsModal style={[sheet.sheet, { paddingBottom: insets.bottom + 24 }]}>
          <View style={sheet.grabber} />
          {label ? <Text style={sheet.label}>{label}</Text> : null}
          <View style={sheet.head}>
            <Text style={sheet.title} accessibilityRole="header">
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Chiudi"
              onPress={onClose}
              style={sheet.close}
            >
              <X size={20} color={colors.soft} />
            </Pressable>
          </View>
          <ScrollView
            ref={page}
            onLayout={() => {
              const y = keep?.();
              if (y) page.current?.scrollTo({ y, animated: false });
            }}
            bounces={false}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * A decision, as in the Impostazioni mockup: title, what happens, one full
 * bordeaux button and a quiet way out. No red: it is a choice, not an error.
 */
export function ConfirmSheet({
  open,
  onClose,
  title,
  text,
  confirm,
  cancel,
  onConfirm,
  busy,
  disabled,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  text: string;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
  busy?: boolean;
  /** Until a box is ticked (« Ho capito: non si può annullare »). */
  disabled?: boolean;
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const animation = useSheetAnimation();
  // While the server works, the sheet stays: no second tap, no half-closed state.
  const close = busy ? () => undefined : onClose;
  return (
    <Modal visible={open} transparent animationType={animation} onRequestClose={close}>
      <Pressable
        style={sheet.scrim}
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel={cancel}
      />
      <View accessibilityViewIsModal style={[sheet.sheet, { paddingBottom: insets.bottom + 24 }]}>
        <View style={[sheet.grabber, { marginBottom: 14 }]} />
        <Text style={[sheet.title, { flex: 0 }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={confirmSt.text}>{text}</Text>
        {children}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !!disabled, busy: !!busy }}
          disabled={disabled || busy}
          onPress={onConfirm}
          style={({ pressed }) => [
            confirmSt.primary,
            disabled && { opacity: 0.4 },
            pressed && { opacity: 0.88 },
          ]}
        >
          {busy ? (
            <ActivityIndicator color={colors.cream} />
          ) : (
            <Text style={confirmSt.primaryText}>{confirm}</Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={onClose}
          style={({ pressed }) => [
            confirmSt.secondary,
            pressed && { backgroundColor: 'rgba(110,36,52,.06)' },
          ]}
        >
          <Text style={confirmSt.secondaryText}>{cancel}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const confirmSt = StyleSheet.create({
  text: {
    marginTop: 10,
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    lineHeight: 23,
    color: colors.ink,
  },
  primary: {
    marginTop: 20,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bordeaux,
  },
  primaryText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 17, color: colors.cream },
  secondary: {
    marginTop: 4,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
});

export const sheet = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(43,33,30,.34)' },
  // On a tablet, the sheet keeps a phone's width, in the middle.
  sheet: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    marginTop: 'auto',
    maxHeight: '92%',
    paddingTop: 10,
    paddingHorizontal: 20,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.cream,
  },
  grabber: {
    width: 36,
    height: 5,
    alignSelf: 'center',
    marginBottom: 8,
    borderRadius: 3,
    backgroundColor: 'rgba(107,94,87,.3)',
  },
  label: {
    marginBottom: 4,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.bordeaux,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: {
    flex: 1,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    lineHeight: 31,
    color: colors.bordeaux,
  },
  close: {
    width: 48,
    height: 48,
    marginRight: -10,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sub: { fontFamily: 'Nunito_400Regular', fontSize: 14, lineHeight: 20, color: colors.soft },
});
