// Barre d'onglets de la maquette : actif en terracotta, point doré dessous.
// 4 onglets en V1 : le Chat de la maquette est gardé pour la V2.
import { useQueryClient } from '@tanstack/react-query';
import { Redirect, useIsFocused } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import type { Icon } from 'phosphor-react-native';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LIVE_MS } from '../../api/retry';
import { Feather, InfinityLoop, PuzzlePiece, SunHorizon } from '../../components/icons';
import { playHearts } from '../../components/cuori';
import { useToast } from '../../components/inizio';
import { useReducedMotion } from '../../components/motion';
import { Press } from '../../components/press';
import { useCouple, useSession } from '../../state/session';
import { HeartWatch } from '../../state/ti-penso';
import { colors } from '../../theme/colors';
import { type } from '../../theme/type';

const TABS: Record<string, { label: string; icon: Icon }> = {
  oggi: { label: 'Oggi', icon: SunHorizon },
  domanda: { label: 'Domanda', icon: Feather },
  giochi: { label: 'Giochi', icon: PuzzlePiece },
  noi: { label: 'Noi', icon: InfinityLoop },
};

/** Width of the centred column on a tablet (`app/_layout.tsx`). */
const COLUMN = 640;

/** Past the column, the line above the bar would stop in mid-air: the bar floats instead. */
const useWide = () => useWindowDimensions().width > COLUMN;

/** Room the bar takes at the bottom of the screen: the toast shows above it. */
const barRoom = (bottom: number, wide: boolean) =>
  wide ? 64 + Math.max(bottom, 12) : 59 + Math.max(bottom, 8);

/** The gold point under the tab you are on: it lights as the page comes in. */
function Dot({ on }: { on: boolean }) {
  const still = useReducedMotion();
  const lit = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(lit, {
      toValue: on ? 1 : 0,
      duration: still ? 0 : 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [on, still, lit]);
  return <Animated.View style={[styles.dot, { opacity: lit, transform: [{ scale: lit }] }]} />;
}

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const wide = useWide();
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        wide
          ? [styles.barWide, { marginBottom: Math.max(insets.bottom, 12) }]
          : { paddingBottom: Math.max(insets.bottom, 8) },
      ]}
    >
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const active = state.index === i;
        const I = tab.icon;
        return (
          <Press
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            onPress={() => {
              if (!active) navigateToTab(route.key);
            }}
            style={styles.tab}
          >
            <I
              size={24}
              color={active ? colors.terracotta : colors.soft}
              weight={active ? 'regular' : 'light'}
            />
            <Text style={active ? styles.labelOn : styles.labelOff}>{tab.label}</Text>
            <Dot on={active} />
          </Press>
        );
      })}
    </View>
  );
}

/** While the partner has not joined yet, the space is looked at this often. */
const WAITING_POLL_MS = 8_000;

export default function TabsLayout() {
  const { signedIn } = useSession();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const toast = useToast({ bottom: barRoom(insets.bottom, useWide()) });
  const { data: known } = useCouple();
  const alone = known?.status === 'WAITING' && !known.closed;
  // Then as long as the tabs are on screen: a project, a date, a departure.
  const here = useIsFocused();
  const couple = useCouple({ poll: here && (alone ? WAITING_POLL_MS : LIVE_MS) });

  // The partner has just joined: every tab opens, wherever the person is.
  const wasAlone = useRef(alone);
  const partner = known?.partner?.firstName ?? null;
  const together = known?.status === 'COMPLETE' && !known.closed;
  useEffect(() => {
    if (wasAlone.current && together) {
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'couple' });
      playHearts({ kind: 'join' });
      toast.show(`${partner ?? 'Il tuo partner'} è con te: il vostro spazio è aperto.`);
    }
    wasAlone.current = alone;
  }, [alone, together]);

  // The session ended, the space was erased or the partner left: the tabs give
  // way. Each redirect fires only while the tabs are on screen.
  if (!signedIn || couple.data === null) return <Redirect href="/" />;
  if (couple.data?.closed) return <Redirect href="/spazio-chiuso" />;
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <TabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: colors.cream },
          // One page gives way to the next, quickly.
          animation: still ? 'none' : 'fade',
        }}
      >
        <Tabs.Screen name="oggi" />
        <Tabs.Screen name="domanda" />
        <Tabs.Screen name="giochi" />
        <Tabs.Screen name="noi" />
      </Tabs>
      {together ? <HeartWatch partner={partner} /> : null}
      {toast.node}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingTop: 4,
    paddingHorizontal: 6,
    backgroundColor: colors.cream,
    borderTopWidth: 1,
    borderTopColor: 'rgba(201,168,106,.35)',
  },
  barWide: {
    marginHorizontal: 20,
    paddingBottom: 4,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    borderRadius: 32,
    backgroundColor: colors.white,
  },
  tab: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 2 },
  labelOn: { ...type.label, color: colors.ink },
  labelOff: { ...type.meta, color: colors.soft },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.gold, marginTop: 1 },
});
