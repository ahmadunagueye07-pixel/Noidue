// La notification du navigateur (Web Push) : elle arrive sur le téléphone du
// porteur même administration fermée, sans compte à ouvrir nulle part. Le
// service du navigateur (Google, Apple, Mozilla, Microsoft) la transporte sans
// pouvoir la lire. RFC 8291 (chiffrement), RFC 8188 (format), RFC 8292 (signature).
import 'server-only';
import { createCipheriv, createECDH, hkdfSync, randomBytes, type ECDH } from 'node:crypto';
import { importJWK, SignJWT } from 'jose';
import { log } from '@/lib/server/observability/log';

const CURVE = 'prime256v1';
/** Size of a record; a message of ours always fits in one. */
const RECORD = 4096;
/** An alert still matters to a phone that was off for a day. */
const KEEP_SECONDS = 24 * 3600;
const TIMEOUT_MS = 5_000;

export interface PushDevice {
  endpoint: string;
  /** What the browser gave: its public key, and a shared secret (base64url). */
  p256dh: string;
  auth: string;
}

export interface PushMessage {
  title: string;
  body?: string;
  /** The page the notification opens. */
  url?: string;
  /** A new one with the same tag takes the place of the old one. */
  tag?: string;
}

const HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)+push\.apple\.com$/,
  /^([a-z0-9-]+\.)+push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)+notify\.windows\.com$/,
];

/** The server only ever calls the push services of the browsers. */
export function isPushEndpoint(address: string): boolean {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false;
  return HOSTS.some((host) => host.test(url.hostname));
}

const bytes = (base64url: string) => Buffer.from(base64url, 'base64url');

function derive(secret: Buffer, salt: Buffer, info: Buffer | string, length: number): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, salt, info, length));
}

/** Encrypts `text` for one browser. `own` is only given to replay the example of the RFC. */
export function seal(
  text: string,
  device: Pick<PushDevice, 'p256dh' | 'auth'>,
  own?: { privateKey: Buffer; salt: Buffer },
): Buffer {
  const [theirs, auth] = [bytes(device.p256dh), bytes(device.auth)];
  if (theirs.length !== 65 || theirs[0] !== 4 || auth.length !== 16)
    throw new Error('web push: wrong browser keys');
  const key = createECDH(CURVE);
  if (own) key.setPrivateKey(own.privateKey);
  else key.generateKeys();
  const salt = own?.salt ?? randomBytes(16);
  const mine = key.getPublicKey();

  const shared = derive(
    key.computeSecret(theirs),
    auth,
    Buffer.concat([Buffer.from('WebPush: info\0'), theirs, mine]),
    32,
  );
  const cipher = createCipheriv(
    'aes-128-gcm',
    derive(shared, salt, 'Content-Encoding: aes128gcm\0', 16),
    derive(shared, salt, 'Content-Encoding: nonce\0', 12),
  );
  const size = Buffer.alloc(4);
  size.writeUInt32BE(RECORD);
  return Buffer.concat([
    salt,
    size,
    Buffer.from([mine.length]),
    mine,
    cipher.update(text, 'utf8'),
    cipher.update(Buffer.from([2])), // the last record
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}

/**
 * The key that signs for this server, drawn from the one it already has:
 * nothing more to configure, and the same as long as that one is kept.
 */
function serverKey(): ECDH {
  const secret = bytes(process.env.NOIDUE_DATA_KEY ?? '');
  if (secret.length !== 32) throw new Error('web push: NOIDUE_DATA_KEY is missing');
  const key = createECDH(CURVE);
  for (let i = 0; ; i++) {
    try {
      key.setPrivateKey(derive(secret, Buffer.alloc(0), `noidue web push ${i}`, 32));
      return key;
    } catch (err) {
      // Not every number is a key of this curve (one in four billion is not).
      if (i > 3) throw err;
    }
  }
}

/** What the browser asks for before it accepts notifications from us. */
export function vapidPublicKey(): string {
  return serverKey().getPublicKey('base64url');
}

/** Who to write to if we misbehave: the push services want an address. */
function contact(): string {
  try {
    const url = new URL(process.env.APP_URL ?? '');
    if (url.protocol === 'https:') return url.origin;
  } catch {
    // no address configured
  }
  return 'https://noidue.app';
}

async function authorization(endpoint: string, now: Date): Promise<string> {
  const key = serverKey();
  const point = key.getPublicKey();
  const signer = await importJWK(
    {
      kty: 'EC',
      crv: 'P-256',
      x: point.subarray(1, 33).toString('base64url'),
      y: point.subarray(33).toString('base64url'),
      d: key.getPrivateKey('base64url'),
    },
    'ES256',
  );
  const token = await new SignJWT({ sub: contact() })
    .setProtectedHeader({ alg: 'ES256', typ: 'JWT' })
    .setAudience(new URL(endpoint).origin)
    .setExpirationTime(Math.floor(now.getTime() / 1000) + 12 * 3600)
    .sign(signer);
  return `vapid t=${token}, k=${point.toString('base64url')}`;
}

/** `gone`: this browser no longer wants anything, forget it. Never throws. */
export async function sendWebPush(
  device: PushDevice,
  message: PushMessage,
  deps: { fetch?: typeof fetch; now?: Date } = {},
): Promise<'sent' | 'gone' | 'failed'> {
  if (!isPushEndpoint(device.endpoint)) return 'gone';
  let body: Buffer;
  try {
    body = seal(JSON.stringify(message), device);
  } catch {
    return 'gone';
  }
  try {
    const res = await (deps.fetch ?? fetch)(device.endpoint, {
      method: 'POST',
      headers: {
        authorization: await authorization(device.endpoint, deps.now ?? new Date()),
        'content-encoding': 'aes128gcm',
        'content-type': 'application/octet-stream',
        ttl: String(KEEP_SECONDS),
        urgency: 'high',
      },
      body: new Uint8Array(body),
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return 'sent';
    if (res.status === 404 || res.status === 410) return 'gone';
    log.warn('web push refused', { status: res.status });
  } catch (err) {
    log.warn('web push not sent', { error: err instanceof Error ? err.name : 'unknown' });
  }
  return 'failed';
}
