// Après « Iniziamo » : un écran de passage qui annonce la première question.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Arch, H1, Lead } from '../../components/ui';
import { eNome } from '../../lib/italian';
import { prefs } from '../../lib/storage';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';

export function welcomeCopy(o: {
  me: string;
  partner: string;
  joined: boolean;
  ritual: string;
  nowHHMM: string;
}): { title: string; line: string } {
  if (!o.joined)
    return {
      title: o.me ? `Che bello averti qui, ${o.me}.` : 'Che bello avervi qui.',
      line: `Appena ${o.partner} entra, arriva la vostra prima domanda.`,
    };
  const when = o.ritual > o.nowHHMM ? 'Stasera' : 'Domani sera';
  return {
    title: `Che bello avervi qui, ${o.me} ${eNome(o.partner)}.`,
    line: `${when} alle ${o.ritual} arriva la vostra prima domanda.`,
  };
}

export default function Benvenuti() {
  const { me } = useSession();
  const couple = useCouple().data;
  const [partnerName, setPartnerName] = useState('');
  useEffect(() => {
    void prefs.get('partnerName', '').then(setPartnerName);
    const t = setTimeout(() => router.replace('/(tabs)/oggi'), 3200);
    return () => clearTimeout(t);
  }, []);
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const { title, line } = welcomeCopy({
    me: couple?.me.firstName ?? me?.firstName ?? '',
    partner: couple?.partner?.firstName || partnerName.trim() || 'il tuo partner',
    joined: couple?.status === 'COMPLETE',
    ritual: couple?.ritualTime ?? '20:30',
    nowHHMM: hhmm,
  });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Apre Oggi"
      onPress={() => router.replace('/(tabs)/oggi')}
      style={styles.root}
    >
      <Arch width={168} height={196} />
      <H1 center style={{ marginTop: 26, fontSize: 36, lineHeight: 39 }}>
        {title}
      </H1>
      <Lead center>{line}</Lead>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 140,
    backgroundColor: colors.cream,
  },
});
