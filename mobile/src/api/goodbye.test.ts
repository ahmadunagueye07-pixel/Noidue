import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import { eraseAccount, leaveSpace } from './goodbye';

const lost = new ApiError('OFFLINE', 0, true);
const refuse = (code: string, status = 404) => Promise.reject(new ApiError(code, status));
const code = (p: Promise<void>) =>
  p.then(
    () => 'done',
    (e: ApiError) => e.code,
  );

describe('leaving the space', () => {
  it('the answer is lost but it is done: nothing to ask again', async () => {
    const post = vi.fn(() => Promise.reject(lost));
    expect(await code(leaveSpace({ post, get: () => refuse('NO_COUPLE') }))).toBe('done');
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('asked again after that, or erased by my partner meanwhile: done too', async () => {
    const api = { post: () => refuse('NO_COUPLE'), get: () => refuse('NO_COUPLE') };
    expect(await code(leaveSpace(api))).toBe('done');
  });

  it('still in, or still no network: the first error is told', async () => {
    const post = () => Promise.reject(lost);
    expect(await code(leaveSpace({ post, get: async <T>() => ({ id: 'c' }) as T }))).toBe(
      'OFFLINE',
    );
    expect(await code(leaveSpace({ post, get: () => refuse('SERVER', 500) }))).toBe('OFFLINE');
  });
});

describe('erasing the account', () => {
  const del = () => Promise.reject(lost);
  it('the answer is lost, the server no longer knows the account: it is gone', async () => {
    expect(await code(eraseAccount({ del, get: () => refuse('ACCOUNT_GONE', 401) }, 1))).toBe(
      'done',
    );
  });

  it('asked again after that: gone, without another call', async () => {
    const get = vi.fn(() => refuse('OFFLINE', 0));
    expect(await code(eraseAccount({ del: () => refuse('ACCOUNT_GONE', 401), get }, 1))).toBe(
      'done',
    );
    expect(get).not.toHaveBeenCalled();
  });

  it('a session that ended for another reason never passes for an erased account', async () => {
    const ended = () => refuse('SESSION_EXPIRED', 401);
    expect(await code(eraseAccount({ del: ended, get: ended }, 1))).toBe('SESSION_EXPIRED');
    expect(await code(eraseAccount({ del, get: async <T>() => ({}) as T }, 1))).toBe('OFFLINE');
  });
});
