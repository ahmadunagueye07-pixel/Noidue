// « Account eliminato » (maquette 08) : ce qui a été effacé, dit simplement,
// puis retour au début. Fond crème et monogramme : ce n'est pas une alerte.
import { Redirect, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { ArchPage } from '../components/inizio';
import { PrimaryButton } from '../components/ui';
import { deletedLine } from '../lib/impostazioni';
import { backToStart } from '../lib/nav';
import { useSession } from '../state/session';
import { colors } from '../theme/colors';

export default function AccountEliminato() {
  const { signedIn } = useSession();
  const { p, hp } = useLocalSearchParams<{ p?: string; hp?: string }>();
  // Only right after a deletion: a link that opens this screen otherwise
  // must never make someone believe their account is gone.
  if (signedIn) return <Redirect href="/" />;
  const partner = typeof p === 'string' ? p.trim().slice(0, 40) || null : null;
  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ArchPage
        title="Account eliminato"
        lead={deletedLine(hp === '1', partner)}
        note="Grazie per il tempo passato insieme."
      >
        <PrimaryButton label="Torna all'inizio" onPress={backToStart} />
      </ArchPage>
    </View>
  );
}
