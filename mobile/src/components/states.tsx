// Whole-screen states every tab shares: no network and nothing to show yet,
// and the net under a screen that breaks.
import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { prefs } from '../lib/storage';
import { salute } from '../state/salute';
import { SNAPSHOT_PREFIX } from '../state/snapshot';
import { colors } from '../theme/colors';
import { ArrowsClockwise, WifiSlash } from './icons';
import { H1, IconBubble, Lead, PrimaryButton } from './ui';

/** Opened with no network, and nothing kept on the phone for today. */
export function OfflineState({ onRetry }: { onRetry: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  return (
    <View accessibilityRole="alert" style={{ marginTop: 40 }}>
      <IconBubble icon={WifiSlash} size={56} bg="rgba(233,195,192,.4)" />
      <H1 style={{ marginTop: 20 }}>Non riusciamo a collegarci</H1>
      <Lead>Appena torna la connessione, ritrovate tutto qui: non abbiamo perso nulla.</Lead>
      <PrimaryButton
        label="Riprova"
        busy={busy}
        onPress={() => {
          setBusy(true);
          void onRetry()
            .catch(() => undefined)
            .finally(() => setBusy(false));
        }}
        style={{ marginTop: 24 }}
      />
    </View>
  );
}

/** A screen broke: a calm page and a way back, never a white one. */
export function BrokenScreen({ error, retry }: ErrorBoundaryProps) {
  const insets = useSafeAreaInsets();
  useEffect(() => void SplashScreen.hideAsync().catch(() => undefined), []);
  useEffect(() => salute?.broke(error), [error]);
  // What the phone kept may be what broke it: start again from the server.
  const again = async () => {
    await prefs.removePrefix(SNAPSHOT_PREFIX).catch(() => undefined);
    await retry();
  };
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.cream }}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: 'center',
        paddingHorizontal: 24,
        paddingTop: insets.top + 24,
        paddingBottom: insets.bottom + 24,
      }}
    >
      <IconBubble icon={ArrowsClockwise} size={56} bg="rgba(233,195,192,.4)" />
      <H1 style={{ marginTop: 20 }}>Qualcosa si è inceppato</H1>
      <Lead>Le vostre risposte sono al sicuro. Basta ripartire da qui.</Lead>
      <PrimaryButton label="Riparti" onPress={() => void again()} style={{ marginTop: 24 }} />
    </ScrollView>
  );
}
