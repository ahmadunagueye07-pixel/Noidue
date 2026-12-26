// Stockage en mémoire pour les tests des souvenirs : mêmes règles que le vrai
// (taille et type signés), sans réseau. `put` simule l'envoi fait par l'app.
import type { MediaStorage } from '@/lib/server/noidue/storage';

export interface FakeStorage extends MediaStorage {
  objects: Map<string, { data: Uint8Array; mime: string }>;
  /** The phone's PUT, as the signed URL allows it. */
  put(url: string, data: Uint8Array, mime: string): void;
  /** Fail the next calls (storage down). */
  down: boolean;
}

export function fakeStorage(): FakeStorage {
  const objects = new Map<string, { data: Uint8Array; mime: string }>();
  const s: FakeStorage = {
    objects,
    down: false,
    async presignPut(key, mime, bytes, ttl) {
      const q = new URLSearchParams({ mime, bytes: String(bytes), ttl: String(ttl) });
      return `https://storage.test/put/${encodeURIComponent(key)}?${q}`;
    },
    async presignGet(key, ttl) {
      return `https://storage.test/get/${encodeURIComponent(key)}?ttl=${ttl}`;
    },
    async head(key) {
      if (s.down) throw new Error('storage down');
      const o = objects.get(key);
      return o ? { bytes: o.data.length, mime: o.mime } : null;
    },
    async firstBytes(key, n) {
      if (s.down) throw new Error('storage down');
      return (objects.get(key)?.data ?? new Uint8Array()).subarray(0, n);
    },
    async copy(from, to) {
      if (s.down) throw new Error('storage down');
      const o = objects.get(from);
      if (!o) return false;
      objects.set(to, { data: o.data.slice(), mime: o.mime });
      return true;
    },
    async deleteKey(key) {
      if (s.down) throw new Error('storage down');
      objects.delete(key);
    },
    async list(prefix, max) {
      if (s.down) throw new Error('storage down');
      return [...objects.keys()].filter((k) => k.startsWith(prefix)).slice(0, max);
    },
    put(url, data, mime) {
      const u = new URL(url);
      const key = decodeURIComponent(u.pathname.replace(/^\/put\//, ''));
      // A real signed PUT refuses another size or type.
      if (u.searchParams.get('mime') !== mime) throw new Error('SignatureDoesNotMatch');
      if (Number(u.searchParams.get('bytes')) !== data.length)
        throw new Error('SignatureDoesNotMatch');
      objects.set(key, { data, mime });
    },
  };
  return s;
}

/** A tiny JPEG-looking file of `n` bytes. */
export function jpegBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  b.set([0xff, 0xd8, 0xff, 0xe0]);
  return b;
}

/** A tiny MP4-looking file of `n` bytes. */
export function mp4Bytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  b.set([0, 0, 0, 0x20, ...[...'ftypisom'].map((c) => c.charCodeAt(0))]);
  return b;
}
