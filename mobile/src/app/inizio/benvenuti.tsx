// Après « Iniziamo » : un écran de passage qui annonce la première question.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Arch, H1, Lead } from '../../components/ui';
import { archFor } from '../../lib/arch';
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

/** Margins; then the words, which grow with the phone's text. */
const AROUND = 120;
const WORDS = 230;

export default function Benvenuti() {
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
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
    <ScrollView style={styles.page} contentContainerStyle={{ flexGrow: 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Apre Oggi"
        onPress={() => router.replace('/(tabs)/oggi')}
        style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 96 }]}
      >
        <Arch {...archFor(height - insets.top - insets.bottom - AROUND - WORDS * fontScale, 204)} />
        <H1 center style={{ marginTop: 26 }}>
          {title}
        </H1>
        <Lead center>{line}</Lead>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.cream },
  root: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
});
