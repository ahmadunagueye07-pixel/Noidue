import { describe, expect, it } from 'vitest';
import { codeCells, inviteMessage, normalizeCodeInput, whatsappUrls } from './invite';

describe('invite', () => {
  it('normalise la saisie : majuscules, sans &, -, espaces ; 6 max ; lien collé', () => {
    expect(normalizeCodeInput('g&m-214k')).toBe('GM214K');
    expect(normalizeCodeInput(' GM 214 KXX ')).toBe('GM214K');
    expect(normalizeCodeInput('https://noidue.app/invito/GM214K')).toBe('GM214K');
  });

  it('6 cases ; le & avant la 2e, le tiret avant la 3e', () => {
    const cells = codeCells('GM2');
    expect(cells.map((c) => c.ch)).toEqual(['G', 'M', '2', '', '', '']);
    expect(cells.map((c) => c.sep)).toEqual([null, '&', '-', null, null, null]);
    expect(cells.findIndex((c) => c.active)).toBe(3);
  });

  it('message WhatsApp italien avec prénom et lien', () => {
    expect(inviteMessage('Marco', 'https://noidue.app/invito/GM214K')).toBe(
      'Ciao Marco! Ho creato il nostro spazio su Noidue: una domanda al giorno, solo per noi due. Entra con un tocco, ti aspetto.\nhttps://noidue.app/invito/GM214K',
    );
    expect(inviteMessage('  ', 'u')).toMatch(/^Ciao! Ho creato/);
  });

  it('URL WhatsApp encodée, avec repli web', () => {
    const u = whatsappUrls('a b&c');
    expect(u.app).toBe('whatsapp://send?text=a%20b%26c');
    expect(u.web).toBe('https://wa.me/?text=a%20b%26c');
  });
});
