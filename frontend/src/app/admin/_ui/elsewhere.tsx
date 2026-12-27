'use client';
// « Cela se passe dans l'autre environnement », et le bouton pour y aller.
import type { Stage } from '@/lib/server/noidue/admin/entry';
import { Button } from './controls';
import { useStages } from './shell';

export function Elsewhere({ stage, text, action }: { stage: Stage; text: string; action: string }) {
  const { addressOf, go } = useStages();
  const address = addressOf(stage);
  return (
    <div className="nd-elsewhere">
      <p>{text}</p>
      {address ? (
        <a className="nd-button nd-button-second" href={address}>
          {action}
        </a>
      ) : (
        <Button look="second" onClick={() => go(stage)}>
          {action}
        </Button>
      )}
    </div>
  );
}
