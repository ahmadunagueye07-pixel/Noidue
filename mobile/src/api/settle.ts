import type { QueryClient, QueryKey } from '@tanstack/react-query';

/**
 * What the server has just answered to a change is the truth. The screens read
 * on their own every few seconds: a reading that left before the change, and
 * lands after it, would put the old state back until the next one. Those still
 * on their way are given up first.
 */
export async function settle<T>(
  qc: QueryClient,
  queryKey: QueryKey,
  next: T | ((shown: T | undefined) => T | undefined),
): Promise<void> {
  await qc.cancelQueries({ queryKey, exact: true });
  qc.setQueryData<T>(queryKey, next as T);
}
