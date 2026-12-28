import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, testDb } from '@/test-utils/noidue-db';

vi.mock('./alerts', () => ({ noteAlert: vi.fn(async () => undefined) }));

import { noteAlert } from './alerts';
import { beat, checkClocks } from './heartbeat';

const NOW = new Date('2026-12-27T20:00:00Z');
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

/** The real server: the only one where Vercel runs the scheduled tasks. */
function realServer() {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('VERCEL_ENV', 'production');
}

beforeEach(realServer);
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describeDb('the clocks', () => {
  it('both have just run: nothing to say', async () => {
    await beat('evening', ago(14));
    await beat('push', ago(9));
    await checkClocks(NOW);
    expect(noteAlert).not.toHaveBeenCalled();
  });

  it('one has gone silent: an alert that starts at its last run', async () => {
    await beat('evening', ago(40));
    await beat('evening', ago(16)); // its last run, not the first one
    await beat('push', ago(1));
    await checkClocks(NOW);
    expect(noteAlert).toHaveBeenCalledExactlyOnceWith(
      'clock',
      { job: 'evening' },
      { since: ago(16), once: true, now: NOW },
    );
  });

  it('the sending of notifications has stopped too', async () => {
    await beat('evening', ago(1));
    await beat('push', ago(11));
    await checkClocks(NOW);
    expect(vi.mocked(noteAlert).mock.calls.map((c) => c[1])).toEqual([{ job: 'push' }]);
  });

  it('a new server has nothing to compare with yet: the wait starts now', async () => {
    await checkClocks(NOW);
    expect(noteAlert).not.toHaveBeenCalled();
    expect((await testDb.heartbeat.findMany()).map((h) => h.name).sort()).toEqual([
      'evening',
      'push',
    ]);
    // Nothing ever ran: said a quarter of an hour later.
    await checkClocks(new Date(NOW.getTime() + 16 * 60_000));
    expect(vi.mocked(noteAlert).mock.calls.map((c) => c[1])).toEqual([
      { job: 'evening' },
      { job: 'push' },
    ]);
  });

  it('a test server has no scheduled task: its silence means nothing', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    await beat('evening', ago(600));
    await checkClocks(NOW);
    expect(noteAlert).not.toHaveBeenCalled();
  });
});
