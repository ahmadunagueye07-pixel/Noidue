import { describe, expect, it } from 'vitest';
import { JOIN, REVEAL, REVEAL_ENDS_MS, sinceReveal } from './svelare';

describe('the two answers open', () => {
  it('in order: the two halves close, the page is there, my partner first, then me', () => {
    const steps = [
      JOIN.covered,
      JOIN.closed,
      JOIN.lifts,
      REVEAL.threads,
      REVEAL.theirs,
      REVEAL.mine,
      REVEAL.after,
      REVEAL_ENDS_MS,
    ];
    for (let i = 1; i < steps.length; i++) expect(steps[i]!).toBeGreaterThan(steps[i - 1]!);
  });

  it('opens nothing while the big heart is still above the page', () => {
    expect(REVEAL.theirs).toBeGreaterThanOrEqual(JOIN.gone);
  });

  it('is short: everything can be read before two seconds and a half', () => {
    expect(REVEAL_ENDS_MS).toBeLessThanOrEqual(2500);
    // Never a page to wait in front of: something moves at least every half second.
    expect(REVEAL.theirs - JOIN.lifts).toBeLessThanOrEqual(500);
  });

  it('plays once: later the answers are simply there', () => {
    expect(sinceReveal(1_000, 1_000)).toBe(0);
    expect(sinceReveal(1_000, 1_000 + JOIN.closed)).toBe(JOIN.closed);
    expect(sinceReveal(1_000, 1_000 + REVEAL_ENDS_MS)).toBeNull();
    // Nothing opened since the app started; a clock that went back.
    expect(sinceReveal(null, 5_000)).toBeNull();
    expect(sinceReveal(9_000, 5_000)).toBeNull();
  });
});
