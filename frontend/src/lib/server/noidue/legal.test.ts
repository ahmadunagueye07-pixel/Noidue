import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { legalIdentity, privacySections, termsSections, type LegalSection } from './legal';

const text = (sections: LegalSection[]) =>
  sections.flatMap((s) => [s.title, ...s.paragraphs, ...(s.list ?? [])]).join('\n');

const id = legalIdentity({
  LEGAL_NAME: 'Noidue di Rossi Anna',
  LEGAL_EMAIL: 'privacy@noidue.app',
  LEGAL_ADDRESS: 'Via Roma 1, Firenze',
});

describe('legalIdentity', () => {
  it('reads the owner from the environment', () => {
    expect(id).toEqual({
      name: 'Noidue di Rossi Anna',
      email: 'privacy@noidue.app',
      address: 'Via Roma 1, Firenze',
      complete: true,
    });
  });

  it('shows a visible placeholder, never an empty line, while the owner is unknown', () => {
    expect(legalIdentity({ LEGAL_NAME: '  ', LEGAL_EMAIL: undefined })).toEqual({
      name: '[titolare da indicare]',
      email: '[email da indicare]',
      address: null,
      complete: false,
    });
  });
});

describe('Informativa sulla privacy', () => {
  const all = text(privacySections(id));

  it('names the owner and the contact for every request', () => {
    expect(all).toContain('Noidue di Rossi Anna, Via Roma 1, Firenze');
    expect(all).toContain('privacy@noidue.app');
  });

  it('tells what the app really keeps, and for how long', () => {
    expect(all).toContain('restano solo sul tuo telefono');
    expect(all).toContain('per 30 giorni');
    expect(all).toContain('Le notifiche già inviate si cancellano dopo 30 giorni');
  });

  it('tells about photos, videos, their location and the secret garden', () => {
    for (const part of [
      'Foto e video',
      'la posizione non arriva mai sul server',
      'Giardino segreto',
      'il tuo partner non le vede mai',
      "l'archivio delle foto e dei video si trovano negli Stati Uniti",
      'link per scaricare foto e video, validi 7 giorni',
    ])
      expect(all).toContain(part);
  });

  it('tells who sees the profile photo, and when it goes', () => {
    for (const part of [
      'la vede solo chi è con te nello spazio di coppia',
      'foto del profilo compresa, non sono mai pubblici',
      'quando cambi o togli la foto del profilo, si cancella subito',
      'il tuo account, la tua foto del profilo, il tuo compleanno e il vostro spazio di coppia',
    ])
      expect(all).toContain(part);
  });

  it('tells what « Le vostre date » keep, who sees the birthday, and what leaves with the export', () => {
    for (const part of [
      'le date che segnate insieme',
      'il giorno e il mese del tuo compleanno, mai l',
      'Lo vede chi è con te nello spazio di coppia',
      'progetti, date, foto, video',
      'le vostre date, il tuo compleanno',
    ])
      expect(all).toContain(part);
  });

  it('tells what the games keep, who sees it, and what leaves with the export', () => {
    for (const part of [
      'quello che scrivi, scegli o disegni nei giochi',
      'Lo stesso vale per i giochi.',
      'il vostro spazio di coppia, con risposte, giochi',
      'un file con risposte, giochi',
    ])
      expect(all).toContain(part);
  });

  it('tells what « La frase a metà » keeps, who reads it, and what leaves with the export', () => {
    for (const part of [
      'la tua metà della frase della settimana',
      '«La frase a metà» si legge solo quando ci sono entrambe le metà',
      'con risposte, giochi, frasi',
      'un file con risposte, giochi, frasi',
    ])
      expect(all).toContain(part);
    expect(text(termsSections(id))).toContain('Le risposte, le vostre frasi, quello che scrivete');
  });

  it('tells what is counted, and what the app says of itself: numbers, nobody in them', () => {
    for (const part of [
      "Salute dell'app",
      'senza il tuo account',
      'senza il modello del telefono',
      'il nome tecnico della pagina e dell',
      'contiamo le persone, le coppie attive ogni giorno',
      'mostra solo numeri',
      'I conteggi sono numeri senza nomi',
      'si cancella quando il problema è risolto',
    ])
      expect(all).toContain(part);
    // Still true of what the couples write: none of it is ever counted.
    expect(all).toContain('Non li usiamo per statistiche, né per pubblicità.');
  });

  it('tells what a Premium code leaves behind, and that it costs nothing', () => {
    expect(all).toContain('fino a che giorno avete Premium');
    const terms = text(termsSections(id));
    expect(terms).toContain("non si rinnovano da soli e non c'è niente da pagare");
  });

  it('covers the rights, the export and the deletion in the app', () => {
    for (const part of [
      'Scarica i vostri ricordi',
      'Elimina il mio account',
      'consenso esplicito',
      'Garante per la protezione dei dati personali',
      'art. 6',
      'art. 9',
    ])
      expect(all).toContain(part);
  });

  it('promises no advertising and no data sold', () => {
    expect(all).toContain('Nessuna pubblicità');
    expect(all).toContain('nessun dato venduto');
  });
});

describe('Termini di servizio', () => {
  const all = text(termsSections(id));

  it('sets the age, the law and the contact', () => {
    expect(all).toContain('almeno 18 anni');
    expect(all).toContain('legge italiana');
    expect(all).toContain('privacy@noidue.app');
    expect(all).toContain('Noidue di Rossi Anna');
  });
});

describe('legal pages', () => {
  it('are served where the app opens them (mobile/src/lib/legal.ts)', () => {
    for (const page of ['privacy', 'termini']) {
      const file = path.join(process.cwd(), 'src', 'app', page, 'page.tsx');
      expect(existsSync(file)).toBe(true);
      expect(readFileSync(file, 'utf8')).toContain('lang="it"');
    }
  });
});
