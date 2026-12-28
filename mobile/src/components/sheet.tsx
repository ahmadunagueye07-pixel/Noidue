// Feuille qui monte du bas (maquettes Oggi, Noi, Impostazioni) : la page derrière
// s'assombrit, la feuille arrive, un toucher à côté la ferme. Le clavier ne cache
// jamais le bouton.
import { useRef, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, off } from '../theme/colors';
import { type } from '../theme/type';
import { RoundButton } from './header';
import { X } from './icons';
import { useRise } from './motion';
import { Press } from './press';
import { TextButton } from './ui';

/** Air kept at the sides of a sheet; its content scrolls over all of it. */
const SIDE = 20;

/** What every sheet shares. Mounted with the window: it comes up each time it opens. */
function Frame({
  onClose,
  away,
  head,
  keep,
  children,
}: {
  onClose: () => void;
  /** What a touch beside the sheet does, for a screen reader. */
  away: string;
  head: ReactNode;
  keep?: (() => number | null) | undefined;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const rise = useRise();
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    // Edge to edge, Android no longer shrinks the window either: same rule as iOS.
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <Pressable
        style={sheet.scrim}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={away}
      />
      <Animated.View accessibilityViewIsModal style={[sheet.sheet, rise]}>
        <View style={sheet.grabber} />
        {head}
        <ScrollView
          ref={page}
          onLayout={() => {
            const y = keep?.();
            if (y) page.current?.scrollTo({ y, animated: false });
          }}
          bounces={false}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          // The edge of the sheet, not of its text: a button keeps its whole shadow.
          contentContainerStyle={{ paddingHorizontal: SIDE, paddingBottom: insets.bottom + 24 }}
        >
          {children}
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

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
  /** Small line above the title (e.g. « Il rituale · 1 di 3 »). */
  label?: string;
  /** How far down is what must stay in sight when the keyboard takes its share. */
  keep?: () => number | null;
  children: ReactNode;
}) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Frame
        onClose={onClose}
        away="Chiudi"
        keep={keep}
        head={
          <View style={sheet.head}>
            <View style={{ flex: 1 }}>
              {label ? <Text style={sheet.label}>{label}</Text> : null}
              <Text style={sheet.title} accessibilityRole="header">
                {title}
              </Text>
            </View>
            <RoundButton icon={X} label="Chiudi" onPress={onClose} />
          </View>
        }
      >
        {children}
      </Frame>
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
  // While the server works, the sheet stays: no second tap, no half-closed state.
  const close = busy ? () => undefined : onClose;
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <Frame
        onClose={close}
        away={cancel}
        head={
          <View style={[sheet.head, { paddingTop: 6 }]}>
            <Text style={[sheet.title, { flex: 1 }]} accessibilityRole="header">
              {title}
            </Text>
          </View>
        }
      >
        <Text style={confirmSt.text}>{text}</Text>
        {children}
        <Press
          accessibilityRole="button"
          accessibilityState={{ disabled: !!disabled, busy: !!busy }}
          disabled={disabled || busy}
          onPress={onConfirm}
          style={[confirmSt.primary, disabled && { backgroundColor: off.fill }]}
        >
          {busy ? (
            <ActivityIndicator color={colors.cream} />
          ) : (
            <Text style={[confirmSt.primaryText, disabled && { color: off.text }]}>{confirm}</Text>
          )}
        </Press>
        <TextButton label={cancel} onPress={close} style={{ marginTop: 4 }} />
      </Frame>
    </Modal>
  );
}

const confirmSt = StyleSheet.create({
  text: { ...type.body, marginTop: 8, color: colors.inkSoft },
  primary: {
    marginTop: 20,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bordeaux,
  },
  primaryText: { ...type.button, textAlign: 'center', color: colors.cream },
});

export const sheet = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(43,33,30,.42)' },
  // On a tablet, the sheet keeps a phone's width, in the middle.
  sheet: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    marginTop: 'auto',
    maxHeight: '92%',
    paddingTop: 10,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.cream,
  },
  grabber: {
    width: 36,
    height: 5,
    alignSelf: 'center',
    borderRadius: 3,
    backgroundColor: 'rgba(107,94,87,.3)',
  },
  head: {
    paddingTop: 10,
    paddingBottom: 4,
    paddingHorizontal: SIDE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  label: { ...type.label, marginBottom: 2, color: colors.soft },
  title: { ...type.title, color: colors.bordeaux },
  sub: { ...type.text, color: colors.soft },
});
