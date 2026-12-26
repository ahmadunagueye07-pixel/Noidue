// Page ouverte par le lien d'invitation WhatsApp quand l'app n'a pas
// intercepté le lien : elle tente d'ouvrir Noidue, sinon renvoie aux stores.
import { inviteLinks } from '@/lib/server/noidue/invite-links';

export const dynamic = 'force-dynamic';

const C = {
  creme: '#FDF7EE',
  bordeaux: '#6E2434',
  terracotta: '#B05831',
  ink: '#2B211E',
  soft: '#6B5E57',
};

export default async function InvitoPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const links = inviteLinks(code);
  const button = {
    display: 'block',
    margin: '12px auto',
    maxWidth: 320,
    padding: '16px 20px',
    borderRadius: 28,
    textDecoration: 'none',
    fontWeight: 700,
  } as const;
  return (
    <main
      lang="it"
      style={{
        minHeight: '100vh',
        background: C.creme,
        color: C.ink,
        fontFamily: 'Georgia, serif',
        textAlign: 'center',
        padding: '64px 24px',
      }}
    >
      {links.app ? <meta httpEquiv="refresh" content={`0;url=${links.app}`} /> : null}
      <h1 style={{ color: C.bordeaux, fontSize: 44, margin: 0 }}>Noidue</h1>
      <p style={{ color: C.terracotta, fontStyle: 'italic', fontSize: 20, marginTop: 4 }}>
        Noi due, una storia
      </p>
      <p style={{ fontFamily: 'system-ui, sans-serif', margin: '32px auto', maxWidth: 360 }}>
        {links.code
          ? 'Il tuo partner ti aspetta. Apri Noidue: vi colleghiamo con un tocco.'
          : 'Questo invito non ci risulta. Chiedi un nuovo invito al tuo partner.'}
      </p>
      {links.app ? (
        <a href={links.app} style={{ ...button, background: C.terracotta, color: C.creme }}>
          Apri Noidue
        </a>
      ) : null}
      {links.ios ? (
        <a href={links.ios} style={{ ...button, background: '#fff', color: C.ink }}>
          Scarica per iPhone
        </a>
      ) : null}
      {links.android ? (
        <a href={links.android} style={{ ...button, background: '#fff', color: C.ink }}>
          Scarica per Android
        </a>
      ) : null}
      {links.code ? (
        <p style={{ fontFamily: 'system-ui, sans-serif', color: C.soft, marginTop: 32 }}>
          Codice di riserva:{' '}
          {`${links.code.slice(0, 1)}&${links.code.slice(1, 2)}-${links.code.slice(2)}`}
        </p>
      ) : null}
    </main>
  );
}
