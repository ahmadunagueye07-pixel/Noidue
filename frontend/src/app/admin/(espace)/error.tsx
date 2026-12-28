'use client';
// « Données indisponibles » : le menu reste là, la page se relit seule dès que
// le serveur répond.
import { Failed } from '../_ui/failed';
import { Page, Skeleton } from '../_ui/shell';

export default function SpaceError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <Failed retry={retry}>
      {(card, waiting) => <Page couples={null}>{waiting ? <Skeleton /> : card}</Page>}
    </Failed>
  );
}
