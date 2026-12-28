// Lit un PNG (8 bits par couleur, avec ou sans transparence), pour vérifier ce
// qui est vraiment dessiné sur une image plutôt que la façon de la dessiner.
import { inflateSync } from 'node:zlib';

export interface Picture {
  width: number;
  height: number;
  /** '#rrggbb' */
  at(x: number, y: number): string;
  /** Pixels of exactly this colour. */
  count(color: string): number;
}

export function readPng(file: Uint8Array): Picture {
  const png = Buffer.from(file.buffer, file.byteOffset, file.byteLength);
  if (png.toString('latin1', 1, 4) !== 'PNG') throw new Error('Not a PNG');
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const [depth, kind, , , interlaced] = png.subarray(24, 29);
  if (depth !== 8 || (kind !== 2 && kind !== 6) || interlaced)
    throw new Error(`PNG not read here: depth ${depth}, kind ${kind}`);
  const size = kind === 6 ? 4 : 3;

  const chunks: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    if (png.toString('latin1', at + 4, at + 8) === 'IDAT')
      chunks.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(chunks));

  const line = width * size;
  const px = Buffer.alloc(line * height);
  for (let y = 0; y < height; y++) {
    const from = y * (line + 1);
    const filter = raw[from];
    for (let i = 0; i < line; i++) {
      const at = y * line + i;
      const left = i >= size ? px[at - size]! : 0;
      const up = y ? px[at - line]! : 0;
      const corner = y && i >= size ? px[at - line - size]! : 0;
      px[at] = raw[from + 1 + i]! + guess(filter, left, up, corner);
    }
  }

  const at = (x: number, y: number) => {
    const i = (y * width + x) * size;
    return `#${px.toString('hex', i, i + 3)}`;
  };
  return {
    width,
    height,
    at,
    count(color) {
      const [r, g, b] = Buffer.from(color.slice(1), 'hex');
      let n = 0;
      for (let i = 0; i < px.length; i += size)
        if (px[i] === r && px[i + 1] === g && px[i + 2] === b) n++;
      return n;
    },
  };
}

function guess(filter: number | undefined, left: number, up: number, corner: number): number {
  if (filter === 1) return left;
  if (filter === 2) return up;
  if (filter === 3) return (left + up) >> 1;
  if (filter !== 4) return 0;
  const p = left + up - corner;
  const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
  return a <= b && a <= c ? left : b <= c ? up : corner;
}
