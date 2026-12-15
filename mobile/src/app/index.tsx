import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { type } from '../theme/type';

export default function Home() {
  return (
    <View style={styles.root}>
      <Image
        source={require('../assets/monogramme.png')}
        style={styles.logo}
        resizeMode="contain"
      />
      <Text style={type.hero}>Noidue</Text>
      <Text style={type.subtitle}>Noi due, una storia</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cream,
    gap: 8,
  },
  logo: { width: 220, height: 146 },
});
