// Notifications au premier plan, toucher une notification, et le cœur de « Ti penso ».
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Heart } from '../components/icons';
import { useReducedMotion } from '../components/motion';
import { registerPush } from '../lib/push';
import { useSession } from '../state/session';
import { colors } from '../theme/colors';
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
  const [heart, setHeart] = useState<string | null>(null);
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
    const received = Notifications.addNotificationReceivedListener((n) => {
      const data = n.request.content.data;
      refresh(data);
      if ((data as { kind?: string } | undefined)?.kind === 'ti_penso') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setHeart(n.request.content.title ?? 'Ti pensa');
      }
    });
    const tapped = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      received.remove();
      tapped.remove();
    };
  }, [signedIn, queryClient]);

  return heart ? <HeartBurst text={heart} onDone={() => setHeart(null)} /> : null;
}

function HeartBurst({ text, onDone }: { text: string; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  // Played once, as it starts: a change of the setting applies to the next heart.
  useEffect(() => {
    const anim = Animated.sequence([
      reduce
        ? Animated.timing(v, { toValue: 1, duration: 220, useNativeDriver: true })
        : Animated.spring(v, { toValue: 1, useNativeDriver: true, friction: 5 }),
      Animated.delay(1400),
      Animated.timing(v, { toValue: 0, duration: 350, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => finished && onDone());
    return () => anim.stop();
  }, [v, onDone]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [reduce ? 1 : 0.6, 1] });
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.wrap, { paddingTop: insets.top + 24 }]}
    >
      <Animated.View style={[styles.card, { opacity: v, transform: [{ scale }] }]}>
        <Heart size={26} color={colors.terracotta} weight="fill" />
        <Text style={styles.text}>{text}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.creamWarm,
    borderColor: colors.rose,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 20,
    shadowColor: colors.bordeaux,
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  text: { fontFamily: 'Nunito_700Bold', fontSize: 15, color: colors.bordeaux },
});
