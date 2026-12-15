// Porte d'entrée : envoie vers le bon écran selon session, couple et onboarding.
import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { nextRoute } from '../lib/routing';
import { useCouple, useSession } from '../state/session';
import { colors } from '../theme/colors';

export default function Gate() {
  const { signedIn, onboardingDone } = useSession();
  const couple = useCouple();

  if (signedIn && couple.isPending) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.cream,
        }}
      >
        <ActivityIndicator color={colors.terracotta} />
      </View>
    );
  }
  // Hors ligne avec une session : on laisse Oggi afficher son bandeau calme.
  if (signedIn && couple.isError)
    return <Redirect href={onboardingDone ? '/(tabs)/oggi' : '/inizio/collega'} />;

  return (
    <Redirect
      href={nextRoute({ session: signedIn, couple: couple.data ?? null, onboardingDone })}
    />
  );
}
