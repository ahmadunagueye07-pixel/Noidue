// /termini — Termini di servizio di Noidue, aperti dall'app (Accedi, Impostazioni).
import type { Metadata } from 'next';
import { legalIdentity, termsSections } from '@/lib/server/noidue/legal';
import { LEGAL_MAIN, LegalDocument } from '../_legal/LegalDocument';

export const metadata: Metadata = { title: 'Termini di servizio · Noidue' };

export default function TerminiPage() {
  const identity = legalIdentity();
  return (
    <main lang="it" style={LEGAL_MAIN}>
      <LegalDocument
        title="Termini di servizio"
        sections={termsSections(identity)}
        identity={identity}
        other={{ href: '/privacy', label: 'Informativa sulla privacy' }}
      />
    </main>
  );
}
