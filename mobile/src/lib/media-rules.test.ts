import { describe, expect, it } from 'vitest';
import {
  MEDIA,
  PROFILE,
  SHARE_KEEP_MS,
  captionForm,
  cleanLine,
  fitWithin,
  memoryForm,
  sentPercent,
  shareExpired,
  sharedAt,
  squareCut,
  videoMimeFromHeader,
  videoProblem,
} from './media-rules';

const header = (brand: string, box = 'ftyp') =>
  new Uint8Array([
    0,
    0,
    0,
    24,
    ...[...box].map((c) => c.charCodeAt(0)),
    ...[...brand].map((c) => c.charCodeAt(0)),
  ]);

describe('fitWithin', () => {
  it('une photo déjà petite reste telle quelle', () => {
    expect(fitWithin(1200, 900, 2048)).toBeNull();
    expect(fitWithin(2048, 2048, 2048)).toBeNull();
  });

  it('le côté le plus long revient à la limite', () => {
    expect(fitWithin(4032, 3024, 2048)).toEqual({ width: 2048 });
    expect(fitWithin(3024, 4032, 2048)).toEqual({ height: 2048 });
    expect(fitWithin(4000, 4000, 480)).toEqual({ width: 480 });
  });

  it('des dimensions inconnues ne cassent rien', () => {
    expect(fitWithin(0, 0, 2048)).toBeNull();
    expect(fitWithin(Number.NaN, 100, 2048)).toBeNull();
  });
});

describe('videoMimeFromHeader', () => {
  it("la vidéo d'un iPhone est du QuickTime", () => {
    expect(videoMimeFromHeader(header('qt  '))).toBe('video/quicktime');
  });

  it('les vidéos Android et MP4 sont du MP4 (3GP compris)', () => {
    for (const brand of ['isom', 'mp42', 'mp41', '3gp4', 'avc1', 'M4V '])
      expect(videoMimeFromHeader(header(brand))).toBe('video/mp4');
  });

  it('un autre fichier est refusé, quel que soit son nom', () => {
    expect(videoMimeFromHeader(header('heic'))).toBeNull();
    expect(videoMimeFromHeader(header('isom', 'moov'))).toBeNull();
    expect(videoMimeFromHeader(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBeNull();
    expect(videoMimeFromHeader(new Uint8Array())).toBeNull();
  });
});

describe('videoProblem', () => {
  it('une minute passe, au-delà non', () => {
    expect(videoProblem(60_000, 10)).toBeNull();
    expect(videoProblem(60_400, 10)).toBeNull();
    expect(videoProblem(61_000, 10)).toBe('VIDEO_TOO_LONG');
  });

  it('100 Mo passent, au-delà non', () => {
    expect(videoProblem(30_000, MEDIA.videoBytes)).toBeNull();
    expect(videoProblem(30_000, MEDIA.videoBytes + 1)).toBe('VIDEO_TOO_BIG');
  });

  it('une durée inconnue laisse la taille décider', () => {
    expect(videoProblem(null, 5_000_000)).toBeNull();
  });
});

describe('memoryForm', () => {
  const today = '2026-12-20';

  it('un souvenir complet', () => {
    expect(memoryForm('  Il   nostro\nprimo viaggio ', ' Roma ', '14/02/2024', today)).toEqual({
      ok: true,
      value: { title: 'Il nostro primo viaggio', place: 'Roma', day: '2024-02-14' },
    });
  });

  it('le lieu est facultatif', () => {
    const r = memoryForm('Cena', '   ', '20/12/2026', today);
    expect(r).toEqual({ ok: true, value: { title: 'Cena', place: null, day: '2026-12-20' } });
  });

  it('un titre vide ou trop long', () => {
    expect(memoryForm('   ', '', '01/01/2025', today)).toEqual({
      ok: false,
      error: 'Dai un titolo a questo ricordo.',
    });
    expect(memoryForm('a'.repeat(61), '', '01/01/2025', today).ok).toBe(false);
    expect(memoryForm(`${'a'.repeat(30)}      ${'b'.repeat(29)}`, '', '01/01/2025', today).ok).toBe(
      true,
    );
  });

  it('un lieu trop long', () => {
    expect(memoryForm('Cena', 'x'.repeat(61), '01/01/2025', today)).toEqual({
      ok: false,
      error: 'Il luogo può avere al massimo 60 caratteri.',
    });
  });

  it('une date future, trop ancienne ou impossible est refusée', () => {
    for (const d of ['21/12/2026', '31/12/1949', '31/02/2025', 'ieri', ''])
      expect(memoryForm('Cena', '', d, today)).toEqual({
        ok: false,
        error: 'Scrivi una data passata, per esempio 14/02/2024.',
      });
    expect(memoryForm('Cena', '', '01/01/1950', today).ok).toBe(true);
  });
});

describe('captionForm', () => {
  it('facultative, nettoyée, 140 caractères au plus', () => {
    expect(captionForm('  ')).toEqual({ ok: true, value: null });
    expect(captionForm(' Il  caffè\ndi stamattina ')).toEqual({
      ok: true,
      value: 'Il caffè di stamattina',
    });
    expect(captionForm('x'.repeat(140)).ok).toBe(true);
    expect(captionForm('x'.repeat(141))).toEqual({ ok: false, error: 'Al massimo 140 caratteri.' });
  });
});

describe('cleanLine et sentPercent', () => {
  it('comme le serveur', () => {
    expect(cleanLine('\t a \n b ')).toBe('a b');
  });

  it('pourcentage entier, jamais au-delà de 100', () => {
    expect(sentPercent(0, 100)).toBe(0);
    expect(sentPercent(50, 200)).toBe(25);
    expect(sentPercent(999, 1000)).toBe(99);
    expect(sentPercent(1200, 1000)).toBe(100);
    expect(sentPercent(10, 0)).toBe(0);
  });
});

describe('copies made to share', () => {
  const at = Date.UTC(2026, 11, 20, 18, 0);
  const name = `share-${at.toString(36)}-k3j9x2qa.jpg`;

  it('the time is read back from the name', () => {
    expect(sharedAt(name)).toBe(at);
    expect(sharedAt('lq2x-abc.jpg')).toBeNaN();
    expect(sharedAt('share-!!-abc.jpg')).toBeNaN();
  });

  it('a copy is kept 10 minutes for the app that receives it, then swept', () => {
    expect(shareExpired(name, at)).toBe(false);
    expect(shareExpired(name, at + SHARE_KEEP_MS)).toBe(false);
    expect(shareExpired(name, at + SHARE_KEEP_MS + 1)).toBe(true);
    // A clock set back keeps it until the next sweep, never earlier.
    expect(shareExpired(name, at - 60_000)).toBe(false);
  });

  it('a copy that cannot be dated is swept at once', () => {
    expect(shareExpired('share-.jpg', at)).toBe(true);
    expect(shareExpired('share-zz!-a.mp4', at)).toBe(true);
  });
});

describe('photo du profil', () => {
  it('le carré du milieu, ramené à la limite', () => {
    expect(squareCut(4032, 3024, 1024)).toEqual({
      crop: { originX: 504, originY: 0, width: 3024, height: 3024 },
      size: 1024,
    });
    expect(squareCut(3024, 4032, 1024)).toEqual({
      crop: { originX: 0, originY: 504, width: 3024, height: 3024 },
      size: 1024,
    });
  });

  it('un carré déjà petit reste tel quel', () => {
    expect(squareCut(800, 800, 1024)).toEqual({
      crop: { originX: 0, originY: 0, width: 800, height: 800 },
      size: null,
    });
    expect(squareCut(1024, 1024, 1024)?.size).toBeNull();
  });

  it('une image impaire ou à moitié de pixel ne déborde jamais', () => {
    const cut = squareCut(1001.6, 600.4, 1024)!;
    expect(cut.crop.width).toBe(600);
    expect(cut.crop.originX + cut.crop.width).toBeLessThanOrEqual(1001);
    expect(cut.crop.originY).toBe(0);
  });

  it('des dimensions inconnues ne cassent rien', () => {
    expect(squareCut(0, 100, 1024)).toBeNull();
    expect(squareCut(Number.NaN, 100, 1024)).toBeNull();
  });

  it('les mêmes limites que le serveur', () => {
    expect(PROFILE.photoBytes).toBe(3 * 1024 * 1024);
    expect(PROFILE.photoMax).toBe(1024);
    expect(PROFILE.thumbMax).toBeLessThanOrEqual(MEDIA.thumbMax);
  });
});
