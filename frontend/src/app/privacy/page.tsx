// /privacy — Informativa sulla privacy di Noidue, aperta dall'app (Accedi,
// Impostazioni) e indicata agli store.
import type { Metadata } from 'next';
import { legalIdentity, privacySections } from '@/lib/server/noidue/legal';
import { LEGAL_MAIN, LegalDocument } from '../_legal/LegalDocument';

export const metadata: Metadata = { title: 'Informativa sulla privacy · Noidue' };

export default function PrivacyPage() {
  const identity = legalIdentity();
  return (
    <main lang="it" style={LEGAL_MAIN}>
      <LegalDocument
        title="Informativa sulla privacy"
        sections={privacySections(identity)}
        identity={identity}
        other={{ href: '/termini', label: 'Termini di servizio' }}
      />
    </main>
  );
}
