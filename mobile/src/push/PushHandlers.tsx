// Notifications au premier plan, et toucher une notification.
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { registerPush } from '../lib/push';
import { useSession } from '../state/session';
import { routeForPush, staleAfterPush } from './routes';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export function PushHandlers() {
  const { signedIn, onboardingDone, api, queryClient } = useSession();
  const handled = useRef(new Set<string>());

  // Le jeton Expo peut changer : on le renvoie à chaque ouverture si la permission est déjà accordée.
  useEffect(() => {
    if (!signedIn || !onboardingDone || Platform.OS === 'web') return;
    void Notifications.getPermissionsAsync().then(({ status }) => {
      if (status === 'granted') void registerPush(api);
    });
  }, [signedIn, onboardingDone, api]);

  useEffect(() => {
    if (Platform.OS === 'web' || !signedIn) return;

    const refresh = (data: unknown) => {
      for (const key of staleAfterPush(data))
        void queryClient.invalidateQueries({ queryKey: [key] });
    };
    const open = (response: Notifications.NotificationResponse) => {
      const id = response.notification.request.identifier;
      if (handled.current.has(id)) return;
      handled.current.add(id);
      const data = response.notification.request.content.data;
      refresh(data);
      const to = routeForPush(data);
      if (to) router.navigate(to);
    };

    // App fermée : c'est l'écran d'accueil (app/index.tsx) qui suit la notification.
    const received = Notifications.addNotificationReceivedListener((n) =>
      refresh(n.request.content.data),
    );
    const tapped = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      received.remove();
      tapped.remove();
    };
  }, [signedIn, queryClient]);

  return null;
}
