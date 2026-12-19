// « Account eliminato » (maquette 08) : ce qui a été effacé, dit simplement,
// puis retour au début. Fond crème et monogramme : ce n'est pas une alerte.
import { Redirect, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Arch, H1, PrimaryButton } from '../components/ui';
import { deletedLine } from '../lib/impostazioni';
import { backToStart } from '../lib/nav';
import { useSession } from '../state/session';
import { colors } from '../theme/colors';

export default function AccountEliminato() {
  const insets = useSafeAreaInsets();
  const { signedIn } = useSession();
  const { p, hp } = useLocalSearchParams<{ p?: string; hp?: string }>();
  // Only right after a deletion: a link that opens this screen otherwise
  // must never make someone believe their account is gone.
  if (signedIn) return <Redirect href="/" />;
  const partner = typeof p === 'string' ? p.trim().slice(0, 40) || null : null;
  return (
    <View style={[st.screen, { paddingTop: insets.top + 72, paddingBottom: insets.bottom + 24 }]}>
      <View style={st.center}>
        <Arch width={168} height={196} />
        <H1 center style={{ marginTop: 26 }}>
          Account eliminato
        </H1>
        <Text style={st.body}>{deletedLine(hp === '1', partner)}</Text>
        <Text style={st.thanks}>Grazie per il tempo passato insieme.</Text>
      </View>
      <PrimaryButton label="Torna all'inizio" onPress={backToStart} />
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 24, backgroundColor: colors.cream },
  center: { flex: 1, alignItems: 'center' },
  body: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    lineHeight: 24,
    color: colors.ink,
  },
  thanks: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    lineHeight: 22,
    color: colors.soft,
  },
});
