// Notifications : permission, jeton Expo envoyé au serveur, canal Android.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Api } from '../api/client';

/** Demande la permission puis enregistre le jeton. Ne jette jamais. */
export async function registerPush(api: Api): Promise<'granted' | 'denied' | 'unavailable'> {
  try {
    if (Platform.OS === 'web' || !Device.isDevice) return 'unavailable';
    if (Platform.OS === 'android') {
      // Les noms des canaux doivent rester ceux du serveur (androidChannelFor).
      await Notifications.setNotificationChannelAsync('rituale', {
        name: 'Domanda della sera',
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: '#C4663B',
      });
      await Notifications.setNotificationChannelAsync('coppia', {
        name: 'Tra voi due',
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: '#6E2434',
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return 'denied';
    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas
        ?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return 'unavailable';
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.put('/api/me/push-token', { token: data });
    return 'granted';
  } catch {
    return 'unavailable';
  }
}
