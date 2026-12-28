// Une question passée, en lecture seule.
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ArchivePage } from '../../api/types';
import { AnswerCard, ReactionNote } from '../../components/domanda';
import { PageHeader } from '../../components/header';
import { useHomeSpacing } from '../../components/rituale';
import { formatItalianDate } from '../../lib/dates';
import { myReactionLine, partnerReactionLine, pastEvening } from '../../lib/reactions';
import { questionMeta } from '../../lib/rituale';
import { questionSize } from '../../lib/settimana';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';
import { font, type } from '../../theme/type';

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

  const { tight } = useHomeSpacing();

  if (!item) return <Redirect href="/domanda/archivio" />;
  const myName = couple?.me.firstName ?? me?.firstName ?? '';
  const partner = couple?.partner?.firstName ?? '';
  const [mine, theirs] = [item.reactions?.mine ?? null, item.reactions?.partner ?? null];
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.cream }}
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingHorizontal: 20,
        paddingBottom: insets.bottom + 28,
      }}
    >
      <PageHeader
        over={questionMeta(item)}
        title={item.testo}
        titleStyle={[{ fontFamily: font.said }, questionSize(item.testo, tight)]}
        sub={formatItalianDate(item.day)}
        onBack={back}
      />
      <View style={{ height: 6 }} />
      {item.partner ? (
        <>
          <AnswerCard name={partner} me={false} text={item.partner} />
          <ReactionNote line={myReactionLine(mine)} kind={mine} />
        </>
      ) : null}
      {item.mine ? (
        <>
          <AnswerCard name={myName} me text={item.mine} />
          <ReactionNote line={partnerReactionLine(partner, theirs)} kind={theirs} />
        </>
      ) : null}
      <Text style={styles.foot}>{pastEvening(item).foot}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  foot: { ...type.text, marginTop: 20, textAlign: 'center', color: colors.soft },
});
