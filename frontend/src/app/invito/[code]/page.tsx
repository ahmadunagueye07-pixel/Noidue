// Page ouverte par le lien d'invitation WhatsApp quand l'app n'a pas
// intercepté le lien : elle tente d'ouvrir Noidue, sinon renvoie aux stores.
// Mêmes mots, même arche et mêmes polices que l'invitation dans l'app
// (mobile/src/app/invito/[code].tsx) : c'est le premier regard du partenaire.
import type { Metadata } from 'next';
import { Cormorant_Garamond, Nunito } from 'next/font/google';
import { headers } from 'next/headers';
import type { CSSProperties } from 'react';
import { inviteLinks } from '@/lib/server/noidue/invite-links';

export const dynamic = 'force-dynamic';

const sans = Nunito({ subsets: ['latin'], display: 'swap' });
const serif = Cormorant_Garamond({ subsets: ['latin'], weight: '600', display: 'swap' });

const card = {
  title: 'Un invito su Noidue',
  description: 'Una domanda al giorno, solo per voi due.',
};

/** What WhatsApp shows under the link. */
export const metadata: Metadata = {
  ...card,
  openGraph: {
    ...card,
    siteName: 'Noidue',
    type: 'website',
    locale: 'it_IT',
    images: [{ url: '/noidue/icon-512.png', width: 512, height: 512 }],
  },
  robots: { index: false, follow: false },
};

const C = {
  cream: '#FDF7EE',
  bordeaux: '#6E2434',
  terracotta: '#B05831',
  gold: '#C9A86A',
  ink: '#2B211E',
  inkSoft: '#4A3F3A',
  soft: '#6B5E57',
};

const button: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: 56,
  padding: '12px 24px',
  borderRadius: 999,
  fontSize: 17,
  fontWeight: 800,
};
const filled: CSSProperties = { ...button, background: C.terracotta, color: C.cream };
const outlined: CSSProperties = {
  ...button,
  background: '#fff',
  color: C.ink,
  border: `1px solid ${C.gold}`,
};

function Arch() {
  const line = 'M0.5 236 V102 A101.5 101.5 0 0 1 203.5 102 V236';
  return (
    <div style={{ position: 'relative', width: 204, height: 236, margin: '0 auto' }}>
      <svg width={204} height={236} viewBox="0 0 204 236" aria-hidden style={{ display: 'block' }}>
        <defs>
          <linearGradient id="arch" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#E9C3C0" stopOpacity={0.45} />
            <stop offset="0.52" stopColor="#E9C3C0" stopOpacity={0.22} />
            <stop offset="1" stopColor={C.cream} />
          </linearGradient>
        </defs>
        <path d={`${line} Z`} fill="url(#arch)" />
        <path d={line} fill="none" stroke={C.gold} strokeOpacity={0.55} />
        <path d="M-22 235.5 H226" stroke={C.gold} strokeOpacity={0.55} />
      </svg>
      <img
        src="/noidue/monogramma.webp"
        alt="Noidue"
        width={176}
        height={117}
        style={{ position: 'absolute', left: 14, bottom: 21 }}
      />
    </div>
  );
}

export default async function InvitoPage({ params }: { params: Promise<{ code: string }> }) {
  const [{ code }, asked] = await Promise.all([params, headers()]);
  const links = inviteLinks(code);
  // Without the app, Safari answers an address of its own with an error box.
  const byItself = !/iPhone|iPad|iPod/.test(asked.get('user-agent') ?? '');
  const stores = links.app && (links.ios || links.android);

  return (
    <main
      lang="it"
      className={sans.className}
      style={{
        minHeight: '100vh',
        background: C.cream,
        color: C.inkSoft,
        padding: '48px 24px 40px',
        textAlign: 'center',
        fontSize: 17,
        lineHeight: 1.5,
      }}
    >
      {links.app && byItself ? <meta httpEquiv="refresh" content={`0;url=${links.app}`} /> : null}
      <div style={{ maxWidth: 400, margin: '0 auto' }}>
        <Arch />
        <p style={{ marginTop: 28, fontSize: 15, fontWeight: 800, color: C.terracotta }}>
          {links.code ? 'Un invito su Noidue' : 'Noidue'}
        </p>
        <h1
          className={serif.className}
          style={{
            marginTop: 6,
            fontSize: 36,
            lineHeight: 1.12,
            color: C.bordeaux,
            textWrap: 'balance',
          }}
        >
          {links.code ? 'Il vostro spazio ti aspetta' : 'Questo invito non esiste'}
        </h1>
        <p style={{ marginTop: 14 }}>
          {links.code
            ? 'Il vostro spazio su Noidue è già pronto: una domanda al giorno, solo per voi due.'
            : "Il link è incompleto, oppure il codice è cambiato. Chiedi un nuovo invito a chi te l'ha mandato."}
        </p>
        {links.app ? (
          <div style={{ marginTop: 28 }}>
            <a href={links.app} style={filled}>
              Apri Noidue
            </a>
          </div>
        ) : null}
        {stores ? (
          <div style={{ marginTop: 28, display: 'grid', gap: 12 }}>
            <p>{"Non hai ancora l'app? Scaricala, poi torna qui e tocca «Apri Noidue»."}</p>
            {links.ios ? (
              <a href={links.ios} style={outlined}>
                Scarica per iPhone
              </a>
            ) : null}
            {links.android ? (
              <a href={links.android} style={outlined}>
                Scarica per Android
              </a>
            ) : null}
          </div>
        ) : null}
        {links.code ? (
          <p style={{ marginTop: 32, fontSize: 15, color: C.soft }}>
            Codice di riserva
            <span
              className={serif.className}
              style={{
                display: 'block',
                marginTop: 2,
                fontSize: 30,
                letterSpacing: 2,
                fontVariantNumeric: 'lining-nums',
                color: C.bordeaux,
              }}
            >
              {`${links.code.slice(0, 1)}&${links.code.slice(1, 2)}-${links.code.slice(2)}`}
            </span>
          </p>
        ) : null}
      </div>
    </main>
  );
}
