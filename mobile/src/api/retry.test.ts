import { describe, expect, it } from 'vitest';
import { ApiError } from './client';
import { OFFLINE_POLL_MS, isOffline, pollEvery, retryRead } from './retry';

const lost = new ApiError('OFFLINE', 0);
const late = new ApiError('OFFLINE', 0, true);

describe('retryRead', () => {
  it('tries a failed read twice more; a late one or a refusal, never at once', () => {
    expect([0, 1, 2].map((n) => retryRead(n, lost))).toEqual([true, true, false]);
    expect([0, 1, 2].map((n) => retryRead(n, new ApiError('SERVER', 503)))).toEqual([
      true,
      true,
      false,
    ]);
    // It already waited 10 s: the screen says so, then `pollEvery` asks again.
    expect(retryRead(0, late)).toBe(false);
    expect(retryRead(0, new ApiError('COUPLE_INCOMPLETE', 409))).toBe(false);
  });
});

describe('pollEvery', () => {
  const q = (error: unknown) => ({ state: { error } });

  it('comes back on its own while there is no network, then keeps its own pace', () => {
    expect(pollEvery(false)(q(lost))).toBe(OFFLINE_POLL_MS);
    expect(pollEvery(60_000)(q(late))).toBe(OFFLINE_POLL_MS);
    expect(pollEvery(false)(q(null))).toBe(false);
    expect(pollEvery(60_000)(q(null))).toBe(60_000);
  });

  it('never slows down a screen that already looks more often', () => {
    expect(pollEvery(3_000)(q(lost))).toBe(3_000);
  });

  it('a server refusal is not a lost network', () => {
    expect(isOffline(new ApiError('SERVER', 500))).toBe(false);
    expect(pollEvery(false)(q(new ApiError('NO_COUPLE', 404)))).toBe(false);
  });
});
