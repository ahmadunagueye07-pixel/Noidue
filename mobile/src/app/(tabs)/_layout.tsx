// Barre à 5 onglets de la maquette : actif en terracotta, point doré dessous.
import { Redirect } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import type { Icon } from 'phosphor-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatCircle, Feather, InfinityLoop, PuzzlePiece, SunHorizon } from '../../components/icons';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';

const TABS: Record<string, { label: string; icon: Icon }> = {
  oggi: { label: 'Oggi', icon: SunHorizon },
  domanda: { label: 'Domanda', icon: Feather },
  chat: { label: 'Chat', icon: ChatCircle },
  giochi: { label: 'Giochi', icon: PuzzlePiece },
  noi: { label: 'Noi', icon: InfinityLoop },
};

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}
    >
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const active = state.index === i;
        const I = tab.icon;
        return (
          <Pressable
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
            <Text style={[styles.label, active ? styles.labelOn : styles.labelOff]}>
              {tab.label}
            </Text>
            <View style={[styles.dot, { opacity: active ? 1 : 0 }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const { signedIn } = useSession();
  const couple = useCouple();
  // The session ended, the space was erased or the partner left: the tabs give
  // way. Each redirect fires only while the tabs are on screen.
  if (!signedIn || couple.data === null) return <Redirect href="/" />;
  if (couple.data?.closed) return <Redirect href="/spazio-chiuso" />;
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.cream } }}
    >
      <Tabs.Screen name="oggi" />
      <Tabs.Screen name="domanda" />
      <Tabs.Screen name="chat" />
      <Tabs.Screen name="giochi" />
      <Tabs.Screen name="noi" />
    </Tabs>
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
  tab: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 11 },
  labelOn: { fontFamily: 'Nunito_800ExtraBold', color: colors.ink },
  labelOff: { fontFamily: 'Nunito_600SemiBold', color: colors.soft },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.gold, marginTop: 1 },
});
