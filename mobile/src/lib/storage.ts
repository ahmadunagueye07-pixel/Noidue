// Stockage : jetons dans le trousseau (SecureStore), le reste dans AsyncStorage.
// Sur le web (aperçu de développement), SecureStore n'existe pas : localStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { TokenStorage } from '../api/client';
import type { Tokens } from '../api/types';
import type { KeyValue } from '../offline/queue';

const TOKENS = 'noidue.tokens.v1';

async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
  return SecureStore.getItemAsync(key);
}
async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') return globalThis.localStorage?.setItem(key, value);
  await SecureStore.setItemAsync(key, value);
}
async function secureDelete(key: string): Promise<void> {
  if (Platform.OS === 'web') return globalThis.localStorage?.removeItem(key);
  await SecureStore.deleteItemAsync(key);
}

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
