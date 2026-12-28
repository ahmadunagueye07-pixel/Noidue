import { useFonts } from 'expo-font';
import { Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HeartsStage } from '../components/cuori';
import { useReducedMotion } from '../components/motion';
import { Page } from '../components/page';
import { sweepSharedCopies } from '../lib/media-files';
import { LockGate } from '../lock/LockGate';
import { PushHandlers } from '../push/PushHandlers';
import { salute, watchHealth } from '../state/salute';
import { SessionProvider, useSession } from '../state/session';
import { colors } from '../theme/colors';
import { fontAssets } from '../theme/fonts';

export { BrokenScreen as ErrorBoundary } from '../components/states';

void SplashScreen.preventAutoHideAsync();
watchHealth();

/**
 * Apart, so that a change of page does not draw the whole app again. Said while
 * drawing, not after: a page that breaks as it opens never gets to an effect.
 */
function PageName() {
  salute?.at(useSegments());
  return null;
}

function Root() {
  const { ready } = useSession();
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const go = ready && (fontsLoaded || !!fontError);
  // Pages that slide in fade instead when the phone asks for less motion.
  const slide = useReducedMotion() ? 'fade' : 'default';

  useEffect(() => {
    if (go) void SplashScreen.hideAsync();
  }, [go]);

  // Copies of memories made to share, left by the last session.
  useEffect(() => sweepSharedCopies(), []);

  if (!go) return null;
  return (
    <LockGate>
      <Page>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.cream },
            animation: 'fade',
          }}
        >
          {/* Settings, past evenings, memories, hearts and the sentence slide in and back, as
              pages you came from. */}
          <Stack.Screen name="impostazioni" options={{ animation: slide }} />
          <Stack.Screen name="domanda/archivio" options={{ animation: slide }} />
          <Stack.Screen name="domanda/[day]" options={{ animation: slide }} />
          <Stack.Screen name="cuori/index" options={{ animation: slide }} />
          <Stack.Screen name="cuori/[week]" options={{ animation: slide }} />
          <Stack.Screen name="cuori/poster" options={{ animation: slide }} />
          <Stack.Screen name="frase" options={{ animation: slide }} />
          <Stack.Screen name="ricordi/index" options={{ animation: slide }} />
          <Stack.Screen name="ricordi/[id]" options={{ animation: slide }} />
        </Stack>
      </Page>
      <HeartsStage />
      <PushHandlers />
    </LockGate>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <PageName />
        <Root />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
