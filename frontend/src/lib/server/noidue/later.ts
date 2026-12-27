// Un travail qui peut attendre que la réponse soit partie.
import 'server-only';
import { after } from 'next/server';
import { log } from '@/lib/server/observability/log';

/**
 * Runs `task` once the answer has left; at once when no request is being
 * answered (tests, scripts). A failure is logged, never thrown.
 */
export function later(label: string, task: () => Promise<unknown>): void {
  const run = async () => {
    try {
      await task();
    } catch (err) {
      log.warn(`${label} failed`, { error: err instanceof Error ? err.name : 'unknown' });
    }
  };
  try {
    after(run);
  } catch {
    void run();
  }
}
