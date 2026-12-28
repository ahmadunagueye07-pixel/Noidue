import { afterEach, describe, expect, it, vi } from 'vitest';
import { inviteLinks } from './invite-links';

afterEach(() => vi.unstubAllEnvs());

describe('inviteLinks', () => {
  it('opens the app on the normalized code', () => {
    expect(inviteLinks('g&m-214k').app).toBe('noidue://invito/GM214K');
  });
  it('rejects junk so nothing odd reaches the deep link', () => {
    expect(inviteLinks('<script>').app).toBeNull();
  });
  it('a stray « % » in the link shows « invito non trovato », never a crash', () => {
    expect(() => inviteLinks('%ZZ')).not.toThrow();
    expect(inviteLinks('%ZZ').code).toBeNull();
  });
  it('uses store links from the environment when set', () => {
    vi.stubEnv('NOIDUE_IOS_URL', 'https://apps.apple.com/app/noidue');
    expect(inviteLinks('GM214K').ios).toBe('https://apps.apple.com/app/noidue');
    expect(inviteLinks('GM214K').android).toBeNull();
  });
});
