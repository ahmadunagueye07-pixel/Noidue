import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HeartsStage, noteTouch } from '../components/cuori';
import { useReducedMotion } from '../components/motion';
import { sweepSharedCopies } from '../lib/media-files';
import { LockGate } from '../lock/LockGate';
import { PushHandlers } from '../push/PushHandlers';
import { SessionProvider, useSession } from '../state/session';
import { colors } from '../theme/colors';
import { fontAssets } from '../theme/type';

export { BrokenScreen as ErrorBoundary } from '../components/states';

void SplashScreen.preventAutoHideAsync();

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
      {/* On a tablet or an unfolded phone, the app keeps a phone's width, in the middle. */}
      <View style={st.page} onStartShouldSetResponderCapture={noteTouch}>
        <View style={st.column}>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.cream },
              animation: 'fade',
            }}
          >
            {/* Settings, memories and hearts slide in and slide back, as pages you came from. */}
            <Stack.Screen name="impostazioni" options={{ animation: slide }} />
            <Stack.Screen name="cuori/index" options={{ animation: slide }} />
            <Stack.Screen name="cuori/[week]" options={{ animation: slide }} />
            <Stack.Screen name="cuori/poster" options={{ animation: slide }} />
            <Stack.Screen name="ricordi/index" options={{ animation: slide }} />
            <Stack.Screen name="ricordi/[id]" options={{ animation: slide }} />
          </Stack>
        </View>
      </View>
      <HeartsStage />
      <PushHandlers />
    </LockGate>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', backgroundColor: colors.cream },
  column: { flex: 1, width: '100%', maxWidth: 640 },
});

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
