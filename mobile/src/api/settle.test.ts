import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { settle } from './settle';

/** A reading that has left, and lands when told to. */
function slowRead<T>(qc: QueryClient, key: string) {
  let land: (v: T) => void = () => undefined;
  const read = qc
    .fetchQuery({ queryKey: [key], queryFn: () => new Promise<T>((r) => (land = r)) })
    .catch(() => undefined);
  return { read, land: (v: T) => land(v) };
}

describe('settle', () => {
  it('a reading that left before the write, and lands after, does not undo it', async () => {
    const qc = new QueryClient();
    qc.setQueryData(['couple'], { projects: ['casa'] });
    const before = slowRead(qc, 'couple');
    await settle(qc, ['couple'], { projects: ['casa', 'viaggio'] });
    before.land({ projects: ['casa'] });
    await before.read;
    expect(qc.getQueryData(['couple'])).toEqual({ projects: ['casa', 'viaggio'] });
    expect(qc.getQueryState(['couple'])?.fetchStatus).toBe('idle');
  });

  it('changes only what the server answered about, on what is shown now', async () => {
    const qc = new QueryClient();
    qc.setQueryData(['today'], { mood: 'SERENO', day: '2026-12-26' });
    await settle<{ mood: string; day: string }>(
      qc,
      ['today'],
      (t) => t && { ...t, mood: 'FELICE' },
    );
    expect(qc.getQueryData(['today'])).toEqual({ mood: 'FELICE', day: '2026-12-26' });
  });

  it('leaves the other readings alone', async () => {
    const qc = new QueryClient();
    const other = slowRead<string>(qc, 'giochi');
    await settle(qc, ['couple'], null);
    other.land('le partite');
    await other.read;
    expect(qc.getQueryData(['giochi'])).toBe('le partite');
    expect(qc.getQueryData(['couple'])).toBeNull();
  });
});
