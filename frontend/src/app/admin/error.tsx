'use client';
import { Door } from './_ui/door';
import { Failed } from './_ui/failed';

export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  return <Failed retry={retry}>{(card) => <Door>{card}</Door>}</Failed>;
}
