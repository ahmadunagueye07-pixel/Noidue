import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { importJWK, jwtVerify } from 'jose';
import { isPushEndpoint, seal, sendWebPush, vapidPublicKey } from './web-push';

const b64 = (b: Buffer) => b.toString('base64url');
const raw = (s: string) => Buffer.from(s, 'base64url');

beforeEach(() => {
  vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64'));
  vi.stubEnv('APP_URL', 'https://noidue.example/');
});
afterEach(() => vi.unstubAllEnvs());

/** A browser: its keys, and how it reads what it receives. */
function browser() {
  const own = createECDH('prime256v1');
  own.generateKeys();
  const auth = randomBytes(16);
  const read = (body: Buffer): string => {
    const [salt, size, keyLength] = [body.subarray(0, 16), body.readUInt32BE(16), body[20]!];
    const sender = body.subarray(21, 21 + keyLength);
    const info = Buffer.concat([Buffer.from('WebPush: info\0'), own.getPublicKey(), sender]);
    const ikm = hkdfSync('sha256', own.computeSecret(sender), auth, info, 32);
    const derive = (what: string, length: number) =>
      Buffer.from(
        hkdfSync('sha256', Buffer.from(ikm), salt, `Content-Encoding: ${what}\0`, length),
      );
    const sealed = body.subarray(21 + keyLength);
    expect(sealed.length).toBeLessThanOrEqual(size);
    const open = createDecipheriv('aes-128-gcm', derive('aes128gcm', 16), derive('nonce', 12));
    open.setAuthTag(sealed.subarray(-16));
    const plain = Buffer.concat([open.update(sealed.subarray(0, -16)), open.final()]);
    expect(plain.at(-1)).toBe(2); // the last record of the message
    return plain.subarray(0, -1).toString('utf8');
  };
  return { p256dh: b64(own.getPublicKey()), auth: b64(auth), read };
}

describe('seal: what the push service carries without being able to read it', () => {
  it('gives the example of the standard (RFC 8291, section 5), to the byte', () => {
    const body = seal(
      'When I grow up, I want to be a watermelon',
      {
        p256dh:
          'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
        auth: 'BTBZMqHH6r4Tts7J_aSIgg',
      },
      {
        privateKey: raw('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'),
        salt: raw('DGv6ra1nlYgDCS1FRnbzlw'),
      },
    );
    expect(b64(body)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });

  it('only the browser it is for can read it, and two are never alike', () => {
    const [mine, other] = [browser(), browser()];
    const text = JSON.stringify({ title: 'La base de données ne répond plus' });
    const [one, two] = [seal(text, mine), seal(text, mine)];
    expect(mine.read(one)).toBe(text);
    expect(mine.read(two)).toBe(text);
    // Neither the salt, nor the key it came with, nor what it says.
    for (const [from, to] of [[0, 16], [21, 86], [86]])
      expect(one.subarray(from, to).equals(two.subarray(from, to))).toBe(false);
    expect(() => other.read(one)).toThrow();
  });
});

describe('isPushEndpoint: only the services of the browsers', () => {
  it('accepts theirs, and nothing that looks like them', () => {
    for (const url of [
      'https://fcm.googleapis.com/fcm/send/abc:def',
      'https://fcm.googleapis.com/wp/abc',
      'https://web.push.apple.com/QGx',
      'https://updates.push.services.mozilla.com/wpush/v2/gAAA',
      'https://wns2-par02p.notify.windows.com/w/?token=abc',
    ])
      expect(isPushEndpoint(url), url).toBe(true);
    for (const url of [
      'http://fcm.googleapis.com/fcm/send/abc',
      'https://fcm.googleapis.com:8443/fcm/send/abc',
      'https://user:pass@fcm.googleapis.com/fcm/send/abc',
      'https://evil.example/fcm.googleapis.com',
      'https://evilpush.apple.com/x',
      'https://push.apple.com.evil.example/x',
      'https://storage.googleapis.com/x',
      'https://169.254.169.254/latest',
      'https://localhost/x',
      'ftp://web.push.apple.com/x',
      'nonsense',
      '',
    ])
      expect(isPushEndpoint(url), url).toBe(false);
  });
});

describe('sendWebPush', () => {
  const device = () => ({ endpoint: 'https://web.push.apple.com/QGx', ...browser() });
  const answering = (status: number) =>
    vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) => new Response(null, { status }),
    );

  it('signs for that service only, with a key the browser already knows', async () => {
    const phone = device();
    const fetch = answering(201);
    const now = new Date();
    expect(await sendWebPush(phone, { title: 'Bonsoir' }, { fetch, now })).toBe('sent');
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(phone.endpoint);
    expect(init).toMatchObject({ method: 'POST', redirect: 'error' });
    const headers = new Headers(init!.headers);
    expect(headers.get('content-encoding')).toBe('aes128gcm');
    expect(headers.get('urgency')).toBe('high');
    expect(Number(headers.get('ttl'))).toBeGreaterThan(0);
    expect(phone.read(Buffer.from(init!.body as Uint8Array))).toBe('{"title":"Bonsoir"}');

    const [, token, key] = /^vapid t=([^,]+), k=(.+)$/.exec(headers.get('authorization')!)!;
    expect(key).toBe(vapidPublicKey());
    const point = raw(key!);
    expect([point.length, point[0]]).toEqual([65, 4]);
    const verifier = await importJWK(
      { kty: 'EC', crv: 'P-256', x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)) },
      'ES256',
    );
    const { payload } = await jwtVerify(token!, verifier, {
      audience: 'https://web.push.apple.com',
    });
    expect(payload.sub).toBe('https://noidue.example');
    // Apple and Mozilla refuse a signature that lasts more than a day.
    expect(payload.exp! - now.getTime() / 1000).toBeLessThanOrEqual(24 * 3600);
  });

  it('the key stays the same as long as the server keeps its own', () => {
    const first = vapidPublicKey();
    expect(vapidPublicKey()).toBe(first);
    vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 8).toString('base64'));
    expect(vapidPublicKey()).not.toBe(first);
  });

  it('a browser that turned them off is gone; any other refusal can be tried again', async () => {
    const send = (fetch: typeof globalThis.fetch) =>
      sendWebPush(device(), { title: 'x' }, { fetch });
    expect(await send(answering(410))).toBe('gone');
    expect(await send(answering(404))).toBe('gone');
    expect(await send(answering(403))).toBe('failed');
    expect(await send(answering(500))).toBe('failed');
    expect(await send(vi.fn(() => Promise.reject(new TypeError('fetch failed'))))).toBe('failed');
  });

  it('never calls an address that is not one of a push service', async () => {
    const fetch = answering(201);
    const stolen = { ...device(), endpoint: 'https://169.254.169.254/latest' };
    expect(await sendWebPush(stolen, { title: 'x' }, { fetch })).toBe('gone');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keys that are not keys are gone too, without a crash', async () => {
    const fetch = answering(201);
    for (const wrong of [
      { p256dh: 'AAAA' },
      { p256dh: b64(Buffer.alloc(65, 4)) },
      { auth: 'AAAA' },
    ])
      expect(await sendWebPush({ ...device(), ...wrong }, { title: 'x' }, { fetch })).toBe('gone');
    expect(fetch).not.toHaveBeenCalled();
  });
});
