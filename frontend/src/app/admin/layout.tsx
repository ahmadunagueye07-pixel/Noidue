// Toute l'administration : ses polices, sa feuille de style, sa langue. La
// mise en page ne lit que des cookies : la base attend dans les pages.
import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Nunito } from 'next/font/google';
import type { ReactNode } from 'react';
import { T } from '@/lib/admin/texts';
import { pageLang, pageStage } from '@/lib/server/noidue/admin/page';
import { ConsoleProvider } from './_ui/console';
import './admin.css';

const sans = Nunito({ subsets: ['latin'], variable: '--nd-sans', display: 'swap' });
const serif = Cormorant_Garamond({
  subsets: ['latin'],
  weight: '600',
  variable: '--nd-serif',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const t = T[await pageLang()];
  return {
    title: { default: `Noidue · ${t.admin}`, template: '%s · Noidue' },
    description: null,
    robots: { index: false, follow: false },
    manifest: '/admin/manifest.webmanifest',
    icons: { icon: '/noidue/icon-96.png', apple: '/noidue/icon-180.png' },
    appleWebApp: { capable: true, title: 'Noidue admin' },
    // A long number is not a telephone number.
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = { themeColor: '#fdf7ee', viewportFit: 'cover' };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const [lang, info] = await Promise.all([pageLang(), pageStage()]);
  return (
    <div className={`nd ${sans.variable} ${serif.variable}`} lang={lang}>
      <ConsoleProvider lang={lang} info={info}>
        {children}
      </ConsoleProvider>
    </div>
  );
}
