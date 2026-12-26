// Une question passée, en lecture seule.
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ArchivePage } from '../../api/types';
import { AnswerCard, PastReactions } from '../../components/domanda';
import { CaretLeft } from '../../components/icons';
import { formatItalianDate } from '../../lib/dates';
import { pastEvening } from '../../lib/reactions';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';

type Pages = InfiniteData<ArchivePage>;

export default function Passata() {
  const insets = useSafeAreaInsets();
  const { day } = useLocalSearchParams<{ day: string }>();
  const qc = useQueryClient();
  const { me } = useSession();
  const couple = useCouple().data;
  const item = qc
    .getQueriesData<Pages>({ queryKey: ['archive'] })
    .flatMap(([, d]) => d?.pages.flatMap((p) => p.items) ?? [])
    .find((i) => i.day === day);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/domanda/archivio'));

  if (!item) return <Redirect href="/domanda/archivio" />;
  const myName = couple?.me.firstName ?? me?.firstName ?? '';
  const partner = couple?.partner?.firstName ?? '';
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.cream }}
      contentContainerStyle={{
        paddingTop: insets.top + 8,
        paddingHorizontal: 20,
        paddingBottom: insets.bottom + 28,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Indietro"
        onPress={back}
        style={styles.back}
      >
        <CaretLeft size={22} color={colors.bordeaux} />
      </Pressable>
      <View style={styles.head}>
        <Text style={styles.label}>{`N° ${item.numero} · Tema: ${item.tema}`}</Text>
        <Text style={styles.date}>{formatItalianDate(item.day)}</Text>
      </View>
      <View style={styles.rule} />
      <View style={styles.hero}>
        <Text accessibilityRole="header" style={styles.heroText}>
          {item.testo}
        </Text>
      </View>
      {item.mine ? <AnswerCard name={myName} me text={item.mine} /> : null}
      {item.partner ? <AnswerCard name={partner} me={false} text={item.partner} /> : null}
      <PastReactions me={myName} partner={partner} reactions={item.reactions} />
      <Text style={styles.foot}>{pastEvening(item).foot}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  back: {
    marginLeft: -12,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  head: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  label: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.bordeaux,
  },
  date: { fontFamily: 'Nunito_400Regular', fontSize: 13, color: colors.soft },
  rule: { marginTop: 10, height: 1, backgroundColor: 'rgba(201,168,106,.55)' },
  hero: {
    marginTop: 16,
    padding: 22,
    borderRadius: 28,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.4)',
  },
  heroText: {
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 27,
    lineHeight: 33,
    color: colors.bordeaux,
  },
  foot: {
    marginTop: 16,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    color: colors.soft,
  },
});
