// Onglets de la prochaine tranche : un écran sobre, sans fausse promesse.
import { StyleSheet, View } from 'react-native';
import { colors } from '../theme/colors';
import { H1, Lead, Monogram } from './ui';

export function Soon({ title }: { title: string }) {
  return (
    <View style={styles.root}>
      <Monogram width={150} />
      <H1 center style={{ marginTop: 24 }}>
        {title}
      </H1>
      <Lead center>In arrivo, presto.</Lead>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: colors.cream,
  },
});
