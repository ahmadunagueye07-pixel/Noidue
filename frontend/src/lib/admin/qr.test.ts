import { encode } from 'uqr';
import { expect, it } from 'vitest';
import { qrPath } from './qr';

it('draws every black square of the code, once, in one path', () => {
  const text = 'otpauth://totp/Noidue:porteur%40example.com?secret=ABCDEFGH&issuer=Noidue';
  const { path, size } = qrPath(text);
  const { data } = encode(text, { ecc: 'M', border: 0 });
  expect(size).toBe(data.length);

  const drawn = data.map((row) => row.map(() => 0));
  for (const [, x, y, width] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g))
    for (let i = 0; i < Number(width); i++) drawn[Number(y)]![Number(x) + i]!++;
  expect(drawn).toEqual(data.map((row) => row.map(Number)));
  expect(path).toMatch(/^(M\d+ \d+h\d+v1h-\d+z)+$/);
});
