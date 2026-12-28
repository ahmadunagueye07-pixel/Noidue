import { describe, expect, it } from 'vitest';
import { iso6709At, metadataRegions, readBoxHeader, scrubLocations } from './mp4-location';

/** Latin-1 bytes, as in MP4 boxes (« © » is 0xA9). */
const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const text = (b: Uint8Array) => String.fromCharCode(...b);

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function box(type: string, ...children: Uint8Array[]): Uint8Array {
  const body = concat(children);
  const out = new Uint8Array(8 + body.length);
  new DataView(out.buffer).setUint32(0, out.length);
  out.set(bytes(type), 4);
  out.set(body, 8);
  return out;
}

const reader = (file: Uint8Array) => (offset: number) => file.subarray(offset, offset + 16);

describe('readBoxHeader', () => {
  it('taille sur 32 bits', () => {
    expect(readBoxHeader(box('ftyp', bytes('isom')), 100)).toEqual({ type: 'ftyp', size: 12 });
  });

  it('taille sur 64 bits (grande vidéo)', () => {
    const head = new Uint8Array(16);
    const view = new DataView(head.buffer);
    view.setUint32(0, 1);
    head.set(bytes('mdat'), 4);
    view.setBigUint64(8, 5_000_000_000n);
    expect(readBoxHeader(head, 6_000_000_000)).toEqual({ type: 'mdat', size: 5_000_000_000 });
    expect(readBoxHeader(head, 4_000_000_000)).toBeNull();
  });

  it("taille 0 : jusqu'à la fin du fichier", () => {
    const head = box('mdat');
    new DataView(head.buffer).setUint32(0, 0);
    expect(readBoxHeader(head, 1234)).toEqual({ type: 'mdat', size: 1234 });
  });

  it('un en-tête impossible arrête la lecture', () => {
    const head = box('moov');
    new DataView(head.buffer).setUint32(0, 4);
    expect(readBoxHeader(head, 100)).toBeNull();
    expect(readBoxHeader(box('moov', new Uint8Array(50)), 20)).toBeNull();
    expect(readBoxHeader(new Uint8Array(4), 100)).toBeNull();
  });
});

describe('iso6709At', () => {
  it('reconnaît les positions écrites par les téléphones', () => {
    for (const s of [
      '+45.4642+009.1900/',
      '-33.8688+151.2093/',
      '+45.4642+009.1900+120.500/',
      '+27.5916+086.5640+8850CRSWGS_84/',
      '+402835-0740012/',
      '+4028-07400/',
    ])
      expect(iso6709At(bytes(s), 0)).toBe(s.length);
  });

  it('ignore ce qui ne lui ressemble pas', () => {
    for (const s of ['+45.4642+009.1900', '+12-34/', '1.0+2/', '+45.+009.1/', '+456+0091/', '+'])
      expect(iso6709At(bytes(s), 0)).toBe(0);
  });
});

describe('scrubLocations', () => {
  it("efface la position d'une vidéo Android (©xyz), rien d'autre", () => {
    const xyz = box(
      '\u00a9xyz',
      new Uint8Array([0x00, 0x12, 0x15, 0xc7]),
      bytes('+45.4642+009.1900/'),
    );
    const moov = box('moov', box('mvhd', new Uint8Array(20).fill(7)), box('udta', xyz));
    const before = moov.slice();
    expect(scrubLocations(moov)).toBe(1);
    expect(moov.length).toBe(before.length);
    expect(text(moov)).toContain(' '.repeat(18));
    expect(text(moov)).not.toContain('45.4642');
    // Only the 18 characters of the position changed, all in one place.
    const changed = [...moov.keys()].filter((i) => moov[i] !== before[i]);
    expect(changed.length).toBe(18);
    expect(changed[17]! - changed[0]!).toBe(17);
    expect(text(before.subarray(changed[0], changed[0]! + 18))).toBe('+45.4642+009.1900/');
  });

  it("efface la position d'une vidéo d'iPhone (avec altitude), même plusieurs fois", () => {
    const data = (s: string) => box('data', new Uint8Array([0, 0, 0, 1, 0, 0, 0, 0]), bytes(s));
    const ilst = box(
      'ilst',
      data('+45.4642+009.1900+120.500/'),
      data('+45.4642+009.1900+120.500/'),
    );
    const meta = box('meta', box('keys', bytes('com.apple.quicktime.location.ISO6709')), ilst);
    expect(scrubLocations(meta)).toBe(2);
    expect(text(meta)).not.toMatch(/\+45\.4642/);
    expect(text(meta)).toContain('com.apple.quicktime.location.ISO6709');
  });

  it('ne touche pas à des octets sans position', () => {
    const noise = new Uint8Array(4096);
    for (let i = 0; i < noise.length; i++) noise[i] = (i * 73 + 41) % 256;
    const before = noise.slice();
    expect(scrubLocations(noise)).toBe(0);
    expect(noise).toEqual(before);
  });
});

describe('metadataRegions', () => {
  it("ne lit que les boîtes de métadonnées, jamais l'image ni le son", () => {
    const ftyp = box('ftyp', bytes('qt  '), new Uint8Array(4));
    const mdat = box('mdat', bytes('+45.4642+009.1900/'), new Uint8Array(100));
    const moov = box(
      'moov',
      box('udta', box('\u00a9xyz', new Uint8Array(4), bytes('+45.4642+009.1900/'))),
    );
    const file = concat([ftyp, box('wide'), mdat, moov]);
    const regions = metadataRegions(file.length, reader(file));
    expect(regions).toEqual([{ offset: ftyp.length + 8 + mdat.length, size: moov.length }]);
  });

  it("s'arrête net sur un fichier abîmé", () => {
    const file = concat([box('ftyp', bytes('isom')), new Uint8Array([0, 0, 0, 3, 1, 2, 3, 4])]);
    expect(metadataRegions(file.length, reader(file))).toEqual([]);
  });

  it('une boîte de métadonnées démesurée est laissée de côté', () => {
    const moov = box('moov', new Uint8Array(200));
    expect(metadataRegions(moov.length, reader(moov), 100)).toEqual([]);
    expect(metadataRegions(moov.length, reader(moov), 1000)).toEqual([{ offset: 0, size: 208 }]);
  });
});
