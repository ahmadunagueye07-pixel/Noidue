// Trois petites vibrations : un choix posé, une étape scellée, un battement de
// cœur. Rien sur le web.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export function tick(): void {
  if (Platform.OS !== 'web') void Haptics.selectionAsync();
}

export function buzz(): void {
  if (Platform.OS !== 'web')
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

/** Two soft knocks, the second one lighter. */
export function heartbeat(): void {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), 170);
}
