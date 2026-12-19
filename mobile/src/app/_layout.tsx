import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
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
        {/* Settings slide in over Noi and slide back, as a page you came from. */}
        <Stack.Screen name="impostazioni" options={{ animation: 'default' }} />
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
