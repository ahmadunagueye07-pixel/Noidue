// La santé de cette app sur ce téléphone (lib/salute.ts) : ses ouvertures et
// ses arrêts brusques, dits au serveur sans compte. Rien en développement (un
// rechargement y ressemble à un arrêt), ni dans l'aperçu web.
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { AppState, Platform } from 'react-native';
import { createApi, type TokenStorage } from '../api/client';
import { API_URL } from '../lib/config';
import { createSalute, phoneLine, phoneOf, type Salute } from '../lib/salute';
import { prefs } from '../lib/storage';

const PHONE = phoneOf(Platform.OS, Device.osVersion, Constants.expoConfig?.version);
export const PHONE_LINE = phoneLine(PHONE);

/** A client that holds no session: the server cannot tell whose phone it is. */
const NOBODY: TokenStorage = {
  get: async () => null,
  set: async () => undefined,
  clear: async () => undefined,
};

export const salute: Salute | null = PHONE && !__DEV__ ? forThisPhone(PHONE) : null;

function forThisPhone(phone: NonNullable<typeof PHONE>): Salute {
  const api = createApi({ baseUrl: API_URL, storage: NOBODY, app: PHONE_LINE });
  return createSalute({
    phone,
    store: prefs,
    send: (report) => api.post('/api/app/health', report),
    newId: () => Crypto.randomUUID(),
    uptime: () => Device.getUptimeAsync(),
  });
}

/** A broken app closes anyway, even if the storage no longer answers. */
const WRITE_MS = 1_000;

/** To call once, as early as possible: what breaks before is not seen. */
export function watchHealth(): void {
  if (!salute) return;
  const watch = salute;
  watch.to(AppState.currentState ?? 'unknown');
  AppState.addEventListener('change', (state) => watch.to(state));
  const close = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, fatal) => {
    if (!fatal) return close(error, fatal);
    const late = new Promise((resolve) => setTimeout(resolve, WRITE_MS));
    void Promise.race([watch.failed(error), late]).finally(() => close(error, fatal));
  });
}
