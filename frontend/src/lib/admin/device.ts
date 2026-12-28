// Les notifications sur cet appareil : ce que le navigateur sait faire, et
// l'adresse où lui écrire. Le programme qui les reçoit : app/admin/sw.js.
import { pushSupport, type PushSupport } from './browser';

export interface Device {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Every page of the administration, `/admin` included. */
const SCOPE = '/admin';

const inBase64url = (key: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(key)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

function supportHere(): PushSupport {
  const { userAgent, platform, maxTouchPoints } = navigator;
  return pushSupport({
    worker: 'serviceWorker' in navigator,
    push: 'PushManager' in window,
    permission: 'Notification' in window ? Notification.permission : null,
    // An iPad says it is a Mac; no Mac has a touch screen.
    apple: /iPhone|iPad/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1),
  });
}

function deviceOf(sub: PushSubscription): Device | null {
  const { endpoint, keys } = sub.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) return null;
  return { endpoint, p256dh: keys.p256dh, auth: keys.auth };
}

async function present(): Promise<PushSubscription | null> {
  const worker = await navigator.serviceWorker.getRegistration(SCOPE);
  return (await worker?.pushManager.getSubscription()) ?? null;
}

/** `key`: the public key of the server; an address made for another one is dead. */
export async function thisDevice(
  key: string,
): Promise<{ support: PushSupport; device: Device | null }> {
  const support = supportHere();
  if (support !== 'ready') return { support, device: null };
  try {
    const sub = await present();
    const madeFor = sub?.options.applicationServerKey;
    const mine = sub && madeFor && inBase64url(madeFor) === key;
    return { support, device: mine ? deviceOf(sub) : null };
  } catch {
    return { support, device: null };
  }
}

/** Asks the person, then the browser. */
export async function subscribe(key: string): Promise<Device | 'blocked' | 'failed'> {
  try {
    const answer = await Notification.requestPermission();
    if (answer !== 'granted') return answer === 'denied' ? 'blocked' : 'failed';
    await navigator.serviceWorker.register('/admin/sw.js', {
      scope: SCOPE,
      updateViaCache: 'none',
    });
    const { pushManager } = await navigator.serviceWorker.ready;
    await (await pushManager.getSubscription())?.unsubscribe();
    const sub = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    return deviceOf(sub) ?? 'failed';
  } catch {
    return 'failed';
  }
}

/** The address that is over, for the server to forget it. */
export async function unsubscribe(): Promise<string | null> {
  try {
    const sub = await present();
    await sub?.unsubscribe();
    return sub?.endpoint ?? null;
  } catch {
    return null;
  }
}
