import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { sweepSharedCopies } from '../lib/media-files';
import { LockGate } from '../lock/LockGate';
import { PushHandlers } from '../push/PushHandlers';
import { SessionProvider, useSession } from '../state/session';
import { colors } from '../theme/colors';
import { fontAssets } from '../theme/type';

void SplashScreen.preventAutoHideAsync();

function Root() {
  const { ready } = useSession();
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const go = ready && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (go) void SplashScreen.hideAsync();
  }, [go]);

  // Copies of memories made to share, left by the last session.
  useEffect(() => sweepSharedCopies(), []);

  if (!go) return null;
  return (
    <LockGate>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.cream },
          animation: 'fade',
        }}
      >
        {/* Settings and memories slide in over Noi and slide back, as pages you came from. */}
        <Stack.Screen name="impostazioni" options={{ animation: 'default' }} />
        <Stack.Screen name="ricordi/index" options={{ animation: 'default' }} />
        <Stack.Screen name="ricordi/[id]" options={{ animation: 'default' }} />
      </Stack>
      <PushHandlers />
    </LockGate>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Root />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
