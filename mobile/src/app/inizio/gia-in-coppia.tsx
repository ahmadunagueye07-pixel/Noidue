// « Sei già in uno spazio di coppia » (maquette Marco) : un code tapé à la main
// ouvrirait un second espace. Un compte vit dans un seul espace : on explique
// la règle sans rien révéler à l'autre, avec une issue de chaque côté.
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import type { InvitePreview } from '../../api/types';
import { Users } from '../../components/icons';
import { openWhatsApp, StateView, StepHeader } from '../../components/inizio';
import { PrimaryButton, TextButton } from '../../components/ui';
import { normalizeCodeInput } from '../../lib/invite';
import { inviteText, writeLabel, writeText } from '../../lib/invito';
import { useSession } from '../../state/session';
import { colors } from '../../theme/colors';

export default function GiaInCoppia() {
  const params = useLocalSearchParams<{ codice?: string }>();
  const code = normalizeCodeInput(String(params.codice ?? ''));
  const { api } = useSession();
  // Only for the first name; without it the copy stays correct.
  const preview = useQuery({
    queryKey: ['invite', code],
    enabled: /^[A-Z0-9]{6}$/.test(code),
    retry: false,
    queryFn: () => api.get<InvitePreview>(`/api/invite/${code}`),
  });
  const inviter = preview.data?.inviter ?? null;
  const t = inviteText('already', inviter);
  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <StepHeader step={2} hidden />
      <StateView icon={Users} title={t.title} lead={t.lead} note={t.note}>
        <PrimaryButton label="Torna al mio spazio" onPress={() => router.replace('/')} />
        <TextButton
          label={writeLabel(inviter)}
          onPress={() => void openWhatsApp(writeText('already'))}
        />
      </StateView>
    </View>
  );
}
