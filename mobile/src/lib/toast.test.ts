import { describe, expect, it } from 'vitest';
import { toastDuration } from './toast';

describe('toastDuration', () => {
  it('keeps a short message 2.4 s, as in the mockup', () => {
    expect(toastDuration('File scaricato.')).toBe(2400);
  });

  it('gives a long message the time to be read', () => {
    const text = 'Marco ora vede il prossimo inizio del tuo ciclo e nient’altro.';
    expect(text).toHaveLength(62);
    expect(toastDuration(text)).toBe(62 * 60);
  });

  it('never stays more than 6 s', () => {
    expect(toastDuration('x'.repeat(400))).toBe(6000);
  });
});
