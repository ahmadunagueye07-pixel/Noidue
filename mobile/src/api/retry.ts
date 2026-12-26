// When the app asks the server again on its own. Pure: no React here.
import { ApiError } from './client';

/** While there is no network, the open screen tries again at this pace. */
export const OFFLINE_POLL_MS = 8_000;

/**
 * What my partner does reaches the open app at this pace, all by itself:
 * notifications can be refused, late, or turned off.
 */
export const LIVE_MS = 15_000;

/** No answer from the server: no network, or one too slow to answer in time. */
export function isOffline(err: unknown): boolean {
  return err instanceof ApiError && err.code === 'OFFLINE';
}

/**
 * A read that failed is tried twice more. Not one that already waited its
 * whole time limit: the screen speaks first, and `pollEvery` asks again.
 * A refusal (4xx) is an answer: asking again changes nothing.
 */
export function retryRead(failures: number, err: unknown): boolean {
  if (err instanceof ApiError && (err.timedOut || (err.status >= 400 && err.status < 500)))
    return false;
  return failures < 2;
}

/** Its own pace, and until the network is back, never slower than the offline one. */
export function pollEvery(normal: number | false) {
  return (q: { state: { error: unknown } }): number | false => {
    if (!isOffline(q.state.error)) return normal;
    return normal === false ? OFFLINE_POLL_MS : Math.min(normal, OFFLINE_POLL_MS);
  };
}
