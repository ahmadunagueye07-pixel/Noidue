// Porte d'entrée : envoie vers le bon écran selon session, couple et onboarding.
import * as Notifications from 'expo-notifications';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { SlowNote } from '../components/skeleton';
import { Monogram } from '../components/ui';
import { routeForPush } from '../push/routes';
import { entryWithPush, nextRoute } from '../lib/routing';
import { prefs } from '../lib/storage';
import { wipeSpaceData } from '../state/account-data';
import { useCouple, useSession } from '../state/session';
import { colors } from '../theme/colors';

export default function Gate() {
  const { signedIn, onboardingDone, setOnboardingDone, queue, queryClient } = useSession();
  const couple = useCouple();
  // No space any more (erased, or left): the next one starts from the beginning,
  // and nothing of this one waits on the screens for whoever joins it.
  const noCouple = signedIn && couple.data === null;
  useEffect(() => {
    if (!noCouple || !onboardingDone) return;
    void setOnboardingDone(false);
    void wipeSpaceData(prefs, queue).catch(() => undefined);
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'couple' });
  }, [noCouple, onboardingDone, setOnboardingDone, queue, queryClient]);
  // App ouverte en touchant une notification : on la lit avant de rediriger.
  const [push, setPush] = useState<ReturnType<typeof routeForPush> | undefined>(
    Platform.OS === 'web' ? null : undefined,
  );
  useEffect(() => {
    if (Platform.OS === 'web') return;
    void Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        setPush(r ? routeForPush(r.notification.request.content.data) : null);
        if (r) void Notifications.clearLastNotificationResponseAsync();
      })
      .catch(() => setPush(null));
  }, []);

  if ((signedIn && couple.isPending) || push === undefined) return <Opening />;
  // Hors ligne avec une session : on laisse Oggi afficher son bandeau calme.
  if (signedIn && couple.isError)
    return <Redirect href={onboardingDone ? '/(tabs)/oggi' : '/inizio/collega'} />;

  return (
    <Redirect
      href={entryWithPush(
        nextRoute({ session: signedIn, couple: couple.data ?? null, onboardingDone }),
        push,
      )}
    />
  );
}

/** Only the first time, or after signing in: later the app opens on what it last showed. */
function Opening() {
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 20,
        padding: 32,
        backgroundColor: colors.cream,
      }}
    >
      <Monogram width={120} />
      <ActivityIndicator color={colors.terracotta} />
      <SlowNote />
    </View>
  );
}
