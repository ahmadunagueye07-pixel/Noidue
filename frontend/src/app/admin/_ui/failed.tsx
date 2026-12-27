'use client';
import { useCallback, useEffect, useTransition, type ReactNode } from 'react';
import { reachable } from '@/lib/admin/browser';
import { useConsole } from './console';
import { Button } from './controls';
import { Icon } from './icons';

const AGAIN_MS = 30_000;

export function Failed({
  retry,
  children,
}: {
  retry: () => void;
  /** Where the card goes; `waiting` once the person has asked to try again. */
  children: (card: ReactNode, waiting: boolean) => ReactNode;
}) {
  const { t, say } = useConsole();
  const [waiting, start] = useTransition();

  const again = useCallback(async () => {
    if (await reachable()) start(() => retry());
    else say(t.errors.network);
  }, [retry, say, t]);

  useEffect(() => {
    const timer = setInterval(async () => {
      if (!document.hidden && (await reachable())) retry();
    }, AGAIN_MS);
    return () => clearInterval(timer);
  }, [retry]);

  return children(
    <div role="alert" className="nd-card nd-failed">
      <span className="nd-round">
        <Icon name="wifi-slash" className="nd-bordeaux" />
      </span>
      <h2>{t.failTitle}</h2>
      <p>{t.failText}</p>
      <Button onClick={again}>{t.retry}</Button>
    </div>,
    waiting,
  );
}
