// Deux petites vibrations : un choix posé, une étape scellée. Rien sur le web.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export function tick(): void {
  if (Platform.OS !== 'web') void Haptics.selectionAsync();
}

export function buzz(): void {
  if (Platform.OS !== 'web')
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}
