// Feuille qui monte du bas (maquettes Oggi, Noi, Impostazioni) : titre,
// croix 48 pt, fond qui ferme. Le clavier ne cache jamais le bouton.
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { X } from './icons';

export function Sheet({
  open,
  onClose,
  title,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Small uppercase line above the title (e.g. « Il rituale · 1 di 3 »). */
  label?: string;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={sheet.scrim} onPress={onClose} accessibilityLabel="Chiudi" />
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

export const sheet = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(43,33,30,.34)' },
  sheet: {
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
