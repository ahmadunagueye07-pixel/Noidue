// Passo 1 · Accedi — Apple ou Google, sans mot de passe.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LockSimple } from '../../components/icons';
import { StepHeader } from '../../components/inizio';
import { LegalLine, SignInButtons } from '../../components/sign-in';
import { Arch } from '../../components/ui';
import { archFor } from '../../lib/arch';
import { messageFor } from '../../lib/errors.it';
import { prefs } from '../../lib/storage';
import { colors } from '../../theme/colors';
import { type } from '../../theme/type';

/** Header, margins and buttons; then the words, which grow with the phone's text. */
const AROUND = 260;
const WORDS = 222;

export default function Accedi() {
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const [notice, setNotice] = useState<string | null>(null);

  // The lock signed this phone out (too many wrong codes, or a forgotten one): say why, once.
  useEffect(() => {
    void (async () => {
      const code = await prefs.get<string | null>('signInNotice', null);
      if (code !== 'LOCK_SIGNED_OUT' && code !== 'PIN_RESET') return;
      await prefs.remove('signInNotice');
      setNotice(code);
    })().catch(() => undefined);
  }, []);

  // An invitation opened before signing in: back to it, it joins by itself.
  const next = async () => {
    const pending = await prefs.get<string | null>('pendingInvite', null).catch(() => null);
    router.replace(pending && /^[A-Z0-9]{6}$/.test(pending) ? `/invito/${pending}` : '/');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior="padding">
      <StepHeader step={1} back={false} />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 28 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Arch {...archFor(height - insets.top - insets.bottom - AROUND - WORDS * fontScale)} />
          <Text style={styles.brand}>Noidue</Text>
          <Text style={styles.tagline}>Noi due, una storia</Text>
          <Text style={styles.promise}>Il vostro spazio, solo per voi due.</Text>
        </View>

        <View style={{ gap: 12 }}>
          <SignInButtons
            onSignedIn={() => void next()}
            notice={notice ? { icon: LockSimple, text: messageFor(notice) } : null}
          />
          <LegalLine />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 8 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  brand: { ...type.display, marginTop: 22, color: colors.bordeaux },
  tagline: { ...type.quote, marginTop: 8, color: colors.terracottaText },
  promise: { ...type.body, marginTop: 18, textAlign: 'center', color: colors.ink },
});
