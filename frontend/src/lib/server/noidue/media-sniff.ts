// Les premiers octets d'un fichier disent ce qu'il est vraiment : on ne croit
// ni le nom ni le type annoncé par le téléphone (même règle que upload/sniff.ts).

/** JPEG: FF D8 FF. Photos and thumbnails are always re-encoded as JPEG on the phone. */
export function isJpeg(buf: Uint8Array): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

/** ISO base media brands we accept (MP4, iPhone QuickTime, 3GP from older Android phones). */
const VIDEO_BRANDS = new Set([
  'isom',
  'iso2',
  'iso3',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'M4VP',
  'qt  ',
  '3gp4',
  '3gp5',
  '3gp6',
  '3g2a',
  'mmp4',
  'MSNV',
]);

function ascii(buf: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...buf.subarray(from, to));
}

/** MP4 / MOV: an `ftyp` box first, with a video brand. */
export function isVideoContainer(buf: Uint8Array): boolean {
  if (buf.length < 12 || ascii(buf, 4, 8) !== 'ftyp') return false;
  return VIDEO_BRANDS.has(ascii(buf, 8, 12));
}
