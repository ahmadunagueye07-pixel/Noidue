// La page qu'ouvre le lien de WhatsApp : la carte du lien, un bon lien, un lien cassé, les stores.
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

let agent = 'Mozilla/5.0 (Linux; Android 15; Pixel 9)';
vi.mock('next/headers', () => ({
  headers: () => Promise.resolve(new Headers({ 'user-agent': agent })),
}));

vi.mock('next/font/google', () => {
  const font = () => ({ variable: 'font', className: 'font' });
  return { Inter: font, Nunito: font, Cormorant_Garamond: font };
});

async function page(code: string): Promise<string> {
  const { default: InvitoPage } = await import('./[code]/page');
  const element = (await InvitoPage({ params: Promise.resolve({ code }) })) as ReactElement;
  return renderToStaticMarkup(element);
}

afterEach(() => vi.unstubAllEnvs());

describe('the card WhatsApp makes of the link', () => {
  it('speaks of Noidue, with its picture, and stays out of search engines', async () => {
    const { metadata } = await import('./[code]/page');
    expect(metadata.title).toBe('Un invito su Noidue');
    expect(metadata.description).toBe('Una domanda al giorno, solo per voi due.');
    expect(metadata.openGraph).toMatchObject({
      title: 'Un invito su Noidue',
      description: 'Una domanda al giorno, solo per voi due.',
      images: [{ url: '/noidue/icon-512.png', width: 512, height: 512 }],
      locale: 'it_IT',
    });
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it('no page keeps the name of the starter, and pictures have a full address', async () => {
    vi.stubEnv('APP_URL', 'https://noidue.example');
    vi.resetModules();
    const { metadata } = await import('../layout');
    expect(metadata.title).toBe('Noidue');
    expect(metadata.description).toBe('Noi due, una storia.');
    expect(String(metadata.metadataBase)).toBe('https://noidue.example/');
  });
});

describe('the page of the invitation', () => {
  it('a good link opens the app, and keeps the code in reserve', async () => {
    const html = await page('ga482k');
    expect(html).toContain('href="noidue://invito/GA482K"');
    expect(html).toContain('Il vostro spazio ti aspetta');
    expect(html).toContain('G&amp;A-482K');
    expect(html).not.toContain('Scarica');
  });

  it('opens the app by itself, but on an iPhone, where Safari would show an error', async () => {
    expect(await page('GA482K')).toContain('http-equiv="refresh"');
    agent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X)';
    const html = await page('GA482K');
    expect(html).not.toContain('http-equiv="refresh"');
    expect(html).toContain('href="noidue://invito/GA482K"');
  });

  it('a broken link says what to do, and offers nothing to press', async () => {
    const html = await page('non-un-codice');
    expect(html).toContain('Questo invito non esiste');
    expect(html).toContain('Chiedi un nuovo invito');
    expect(html).not.toContain('Apri Noidue');
    expect(html).not.toContain('Codice di riserva');
  });

  it('without the app: the stores, then the way back', async () => {
    vi.stubEnv('NOIDUE_IOS_URL', 'https://apps.apple.com/app/id1');
    vi.stubEnv('NOIDUE_ANDROID_URL', 'https://play.google.com/store/apps/details?id=app.noidue');
    const html = await page('GA482K');
    expect(html).toContain('https://apps.apple.com/app/id1');
    expect(html).toContain('Scarica per Android');
    expect(html).toContain('poi torna qui');
  });
});
