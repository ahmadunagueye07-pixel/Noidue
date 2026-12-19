// Stockage : jetons dans le trousseau (SecureStore), le reste dans AsyncStorage.
// Sur le web (aperçu de développement), SecureStore n'existe pas : localStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { TokenStorage } from '../api/client';
import type { Tokens } from '../api/types';
import type { KeyValue } from '../offline/queue';

const TOKENS = 'noidue.tokens.v1';

async function secureGet(key: string, opts?: SecureStore.SecureStoreOptions) {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
  return SecureStore.getItemAsync(key, opts);
}
async function secureSet(key: string, value: string, opts?: SecureStore.SecureStoreOptions) {
  if (Platform.OS === 'web') return globalThis.localStorage?.setItem(key, value);
  await SecureStore.setItemAsync(key, value, opts);
}
async function secureDelete(key: string, opts?: SecureStore.SecureStoreOptions) {
  if (Platform.OS === 'web') return globalThis.localStorage?.removeItem(key);
  await SecureStore.deleteItemAsync(key, opts);
}

// Readable only while the phone is unlocked, and never carried by a backup to
// another phone: what the lock keeps (lock/pin-store.ts) stays on this one.
const THIS_PHONE: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const secure = {
  /** null when absent; throws when the keychain cannot be read. */
  get: (key: string) => secureGet(key, THIS_PHONE),
  set: (key: string, value: string) => secureSet(key, value, THIS_PHONE),
  remove: (key: string) => secureDelete(key, THIS_PHONE),
};

export const tokenStorage: TokenStorage = {
  async get() {
    const raw = await secureGet(TOKENS);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Tokens;
    } catch {
      return null;
    }
  },
  set: (t) => secureSet(TOKENS, JSON.stringify(t)),
  clear: () => secureDelete(TOKENS),
};

export const kv: KeyValue = {
  getItem: (k) => AsyncStorage.getItem(k),
  setItem: (k, v) => AsyncStorage.setItem(k, v),
};

export const prefs = {
  async get<T>(key: string, fallback: T): Promise<T> {
    const raw = await AsyncStorage.getItem(`noidue.${key}`);
    if (raw == null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
  set: (key: string, value: unknown) =>
    AsyncStorage.setItem(`noidue.${key}`, JSON.stringify(value)),
  remove: (key: string) => AsyncStorage.removeItem(`noidue.${key}`),
  /** Supprime toutes les clés qui commencent par `prefix` (ex. « draft: »). */
  async removePrefix(prefix: string) {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(`noidue.${prefix}`));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  },
};
