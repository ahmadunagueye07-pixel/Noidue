// L'espace attend encore le partenaire (Oggi, Noi) : un seul message, doux.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { diPartner } from '../lib/italian';
import { prefs } from '../lib/storage';
import { HourglassMedium } from './icons';
import { H1, IconBubble, Lead, PrimaryButton } from './ui';

export function WaitingPartner() {
  const [partnerName, setPartnerName] = useState('');
  useEffect(() => {
    void prefs.get('partnerName', '').then(setPartnerName);
  }, []);
  return (
    <View style={{ marginTop: 40 }}>
      <IconBubble icon={HourglassMedium} size={56} bg="rgba(233,195,192,.4)" />
      <H1 style={{ marginTop: 20 }}>{`In attesa ${diPartner(partnerName)}…`}</H1>
      <Lead>
        Appena entra, il vostro spazio si apre per tutti e due. La prima domanda arriva la sera
        stessa.
      </Lead>
      <PrimaryButton
        label="Reinvia l'invito"
        onPress={() => router.push('/inizio/collega')}
        style={{ marginTop: 24 }}
      />
    </View>
  );
}
