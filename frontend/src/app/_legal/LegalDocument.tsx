// Mise en page commune de /privacy et /termini : la crème et le bordeaux de
// Noidue, une colonne lisible sur téléphone. Le texte vit dans
// lib/server/noidue/legal.ts.
import type { CSSProperties } from 'react';
import { LEGAL_UPDATED, type LegalIdentity, type LegalSection } from '@/lib/server/noidue/legal';

const C = {
  creme: '#FDF7EE',
  bordeaux: '#6E2434',
  terracotta: '#B05831',
  ink: '#2B211E',
  soft: '#6B5E57',
  gold: '#C9A86A',
};

const serif = 'Georgia, "Times New Roman", serif';

export const LEGAL_MAIN: CSSProperties = {
  minHeight: '100vh',
  background: C.creme,
  color: C.ink,
  padding: '48px 20px 64px',
};

export function LegalDocument({
  title,
  sections,
  identity,
  other,
}: {
  title: string;
  sections: LegalSection[];
  identity: LegalIdentity;
  other: { href: string; label: string };
}) {
  return (
    <article
      style={{
        maxWidth: 680,
        margin: '0 auto',
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: 17,
        lineHeight: 1.6,
      }}
    >
      <p style={{ fontFamily: serif, color: C.bordeaux, fontSize: 28, margin: 0 }}>Noidue</p>
      <p style={{ fontFamily: serif, color: C.terracotta, fontStyle: 'italic', margin: '2px 0 0' }}>
        Noi due, una storia
      </p>
      <h1
        style={{
          fontFamily: serif,
          fontWeight: 600,
          color: C.bordeaux,
          fontSize: 36,
          lineHeight: 1.15,
          margin: '36px 0 8px',
        }}
      >
        {title}
      </h1>
      <p style={{ color: C.soft, fontSize: 15, margin: 0 }}>
        Ultimo aggiornamento: {LEGAL_UPDATED}
      </p>
      {sections.map((s) => (
        <section key={s.title} style={{ marginTop: 32 }}>
          <h2
            style={{
              fontFamily: serif,
              fontWeight: 600,
              color: C.bordeaux,
              fontSize: 23,
              lineHeight: 1.25,
              margin: '0 0 8px',
            }}
          >
            {s.title}
          </h2>
          {s.paragraphs.map((p) => (
            <p key={p} style={{ margin: '0 0 10px' }}>
              {p}
            </p>
          ))}
          {s.list ? (
            <ul style={{ margin: 0, paddingLeft: 22 }}>
              {s.list.map((item) => (
                <li key={item} style={{ marginBottom: 8 }}>
                  {item}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
      <footer
        style={{
          marginTop: 44,
          paddingTop: 20,
          borderTop: `1px solid ${C.gold}`,
          color: C.soft,
          fontSize: 15,
        }}
      >
        {identity.complete ? (
          <p style={{ margin: '0 0 8px' }}>
            Contatti:{' '}
            <a href={`mailto:${identity.email}`} style={{ color: C.bordeaux }}>
              {identity.email}
            </a>
          </p>
        ) : null}
        <a href={other.href} style={{ color: C.bordeaux }}>
          {other.label}
        </a>
      </footer>
    </article>
  );
}
