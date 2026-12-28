import { describe, expect, it } from 'vitest';
import { isJpeg, isVideoContainer } from './media-sniff';

const bytes = (...xs: (number | string)[]) =>
  Uint8Array.from(
    xs.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])),
  );

describe('media sniffing', () => {
  it('recognises a JPEG by its first three bytes', () => {
    expect(isJpeg(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true);
    expect(isJpeg(bytes(0x89, 'PNG'))).toBe(false);
    expect(isJpeg(bytes(0xff, 0xd8))).toBe(false);
    expect(isJpeg(new Uint8Array())).toBe(false);
  });

  it('recognises MP4 and MOV files by their ftyp box', () => {
    expect(isVideoContainer(bytes(0, 0, 0, 0x20, 'ftypisom', 0, 0, 2, 0))).toBe(true);
    expect(isVideoContainer(bytes(0, 0, 0, 0x14, 'ftypqt  ', 0, 0, 0, 0))).toBe(true);
    expect(isVideoContainer(bytes(0, 0, 0, 0x18, 'ftypmp42'))).toBe(true);
  });

  it('refuses images, HEIC and anything shorter than a box header', () => {
    expect(isVideoContainer(bytes(0, 0, 0, 0x18, 'ftypheic'))).toBe(false);
    expect(isVideoContainer(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0))).toBe(false);
    expect(isVideoContainer(bytes(0, 0, 0, 0x18, 'ftyp'))).toBe(false);
    expect(isVideoContainer(bytes('<html><body>'))).toBe(false);
  });
});
