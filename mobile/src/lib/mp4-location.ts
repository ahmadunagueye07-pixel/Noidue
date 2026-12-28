// La position GPS d'une vidéo vit dans les métadonnées du fichier MP4/MOV,
// sous forme de texte ISO 6709 terminé par « / » (« +45.4642+009.1900/ ») :
// la boîte `©xyz` d'Android, la clé `com.apple.quicktime.location.ISO6709`
// de l'iPhone. On ne réencode pas la vidéo : ces textes sont remplacés par
// des espaces, à la même place et à la même longueur. La structure du
// fichier ne change pas, la vidéo se lit pareil, la position a disparu.

export interface BoxHeader {
  type: string;
  /** Whole box, header included. */
  size: number;
}

/**
 * The box that starts `head` (its first 8 or 16 bytes), in a file whose
 * remaining length from this box is `left`. Null when the header is not a
 * valid box (then the rest of the file is not walked).
 */
export function readBoxHeader(head: Uint8Array, left: number): BoxHeader | null {
  if (head.length < 8 || left < 8) return null;
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const small = view.getUint32(0);
  const type = String.fromCharCode(head[4]!, head[5]!, head[6]!, head[7]!);
  let size: number;
  if (small === 1) {
    if (head.length < 16) return null;
    const big = view.getBigUint64(8);
    if (big > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    size = Number(big);
    if (size < 16) return null;
  } else if (small === 0) {
    size = left; // the box runs to the end of the file
  } else {
    if (small < 8) return null;
    size = small;
  }
  return size <= left ? { type, size } : null;
}

/** Boxes that hold metadata (never the picture or the sound). */
export const METADATA_BOXES = new Set(['moov', 'udta', 'meta', 'uuid']);

/** A box worth scanning: where it starts and its whole size. */
export interface Region {
  offset: number;
  size: number;
}

/**
 * The top-level metadata boxes of a file of `fileSize` bytes, found from their
 * headers only (`headerAt(offset)` gives up to 16 bytes there): the picture and
 * sound (`mdat`) are never read. A box larger than `maxBox` is left alone.
 */
export function metadataRegions(
  fileSize: number,
  headerAt: (offset: number) => Uint8Array,
  maxBox = 32 * 1024 * 1024,
): Region[] {
  const out: Region[] = [];
  let offset = 0;
  while (offset + 8 <= fileSize) {
    const box = readBoxHeader(headerAt(offset), fileSize - offset);
    if (!box) break;
    if (METADATA_BOXES.has(box.type) && box.size <= maxBox) out.push({ offset, size: box.size });
    offset += box.size;
  }
  return out;
}

const SIGN_PLUS = 0x2b;
const SIGN_MINUS = 0x2d;
const DOT = 0x2e;
const SLASH = 0x2f;
const SPACE = 0x20;

const isSign = (c: number | undefined) => c === SIGN_PLUS || c === SIGN_MINUS;
const isDigit = (c: number | undefined) => c !== undefined && c >= 0x30 && c <= 0x39;
const isIdent = (c: number | undefined) =>
  c !== undefined &&
  ((c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || c === 0x5f);

function digits(b: Uint8Array, i: number): number {
  let n = 0;
  while (isDigit(b[i + n])) n++;
  return n;
}

/** A signed number at `i` whose integer part has an allowed length; its length, or 0. */
function signed(b: Uint8Array, i: number, ok: (intDigits: number) => boolean): number {
  if (!isSign(b[i])) return 0;
  const n = digits(b, i + 1);
  if (!ok(n)) return 0;
  let j = i + 1 + n;
  if (b[j] === DOT) {
    const f = digits(b, j + 1);
    if (f === 0) return 0;
    j += 1 + f;
  }
  return j - i;
}

/**
 * Length of the ISO 6709 position written at `i` (latitude ±DD, ±DDMM or
 * ±DDMMSS; longitude ±DDD, ±DDDMM or ±DDDMMSS; optional fractions, altitude
 * and CRS; the final « / »), or 0.
 */
export function iso6709At(b: Uint8Array, i: number): number {
  const lat = signed(b, i, (n) => n === 2 || n === 4 || n === 6);
  if (!lat) return 0;
  let j = i + lat;
  const lon = signed(b, j, (n) => n === 3 || n === 5 || n === 7);
  if (!lon) return 0;
  j += lon;
  const alt = signed(b, j, (n) => n > 0);
  j += alt;
  if (b[j] === 0x43 && b[j + 1] === 0x52 && b[j + 2] === 0x53) {
    // « CRSWGS_84 »
    j += 3;
    while (isIdent(b[j])) j++;
  }
  return b[j] === SLASH ? j + 1 - i : 0;
}

/** Blanks every ISO 6709 position in `bytes` (in place); how many were found. */
export function scrubLocations(bytes: Uint8Array): number {
  let found = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (!isSign(bytes[i])) continue;
    const n = iso6709At(bytes, i);
    if (n === 0) continue;
    bytes.fill(SPACE, i, i + n);
    found++;
    i += n - 1;
  }
  return found;
}
