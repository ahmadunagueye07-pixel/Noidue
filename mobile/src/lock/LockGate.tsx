// Verrou Face ID / empreinte : à l'ouverture et au retour après plus de 30 s.
import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LockSimple } from '../components/icons';
import { Monogram, PrimaryButton } from '../components/ui';
import { prefs } from '../lib/storage';
import { useSession } from '../state/session';
import { colors } from '../theme/colors';
import { shouldLock } from './shouldLock';

async function canUseBiometrics(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return (
      (await LocalAuthentication.hasHardwareAsync()) &&
      (await LocalAuthentication.isEnrolledAsync())
    );
  } catch {
    return false;
  }
}

export function LockGate({ children }: { children: ReactNode }) {
  const { signedIn } = useSession();
  const [locked, setLocked] = useState(false);
  const [checked, setChecked] = useState(false);
  const background = useRef<number | null>(null);
  const prompting = useRef(false);
  const insets = useSafeAreaInsets();

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      const r = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Sblocca Noidue',
        cancelLabel: 'Annulla',
      });
      if (r.success) setLocked(false);
    } finally {
      prompting.current = false;
    }
  }, []);

  const evaluate = useCallback(
    async (lastBackgroundAt: number | null) => {
      const enabled =
        signedIn && (await prefs.get('lockEnabled', false)) && (await canUseBiometrics());
      const lock = shouldLock(lastBackgroundAt, Date.now(), enabled);
      setLocked(lock);
      setChecked(true);
      if (lock) void unlock();
    },
    [signedIn, unlock],
  );

  useEffect(() => {
    void evaluate(null);
  }, [evaluate]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      // L'invite Face ID elle-même fait passer l'app en « inactive » : on l'ignore.
      if (prompting.current) return;
      if (state === 'background') background.current = Date.now();
      if (state === 'active' && background.current != null) {
        const at = background.current;
        background.current = null;
        void evaluate(at);
      }
    });
    return () => sub.remove();
  }, [evaluate]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {(locked || !checked) && (
        <View
          style={[StyleSheet.absoluteFill, styles.screen, { paddingBottom: insets.bottom + 32 }]}
        >
          {locked && (
            <>
              <View style={styles.center}>
                <Monogram width={120} />
                <View style={styles.row}>
                  <LockSimple size={16} color={colors.bordeaux} weight="bold" />
                  <Text style={styles.title}>Il vostro spazio è protetto</Text>
                </View>
                <Text style={styles.sub}>Solo voi due potete entrare.</Text>
              </View>
              <PrimaryButton label="Sblocca Noidue" onPress={() => void unlock()} />
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.cream, paddingHorizontal: 24, justifyContent: 'flex-end' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  title: { fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 24, color: colors.bordeaux },
  sub: { fontFamily: 'Nunito_400Regular', fontSize: 15, color: colors.soft },
});
