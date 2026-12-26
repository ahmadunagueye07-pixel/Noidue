import { Stack } from 'expo-router';
import { colors } from '../../theme/colors';

export default function InizioLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.cream },
        animation: 'slide_from_right',
      }}
    />
  );
}
