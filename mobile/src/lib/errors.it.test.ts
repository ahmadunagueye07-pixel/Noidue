import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { connectionLead, MESSAGES, messageFor } from './errors.it';

describe('messageFor', () => {
  it('code inconnu → message par défaut', () => {
    expect(messageFor('XYZ')).toBe('Qualcosa non è andato. Riprova tra un attimo.');
  });

  it('messages clés', () => {
    expect(messageFor('OFFLINE')).toBe(
      'Connessione assente o debole. Non abbiamo perso nulla: riprova tra un attimo.',
    );
    expect(messageFor('INVITE_NOT_FOUND')).toBe(
      "Questo codice non ci risulta. Controllalo con chi te l'ha mandato, oppure chiedi un nuovo invito.",
    );
    expect(messageFor('INVITE_EXPIRED')).toContain("L'invito è scaduto");
    expect(messageFor('COUPLE_FULL')).toContain('Questo spazio è già al completo');
  });

  it('a banner says whether the network is absent or only weak', () => {
    expect(connectionLead(new ApiError('OFFLINE', 0))).toBe('Connessione assente');
    expect(connectionLead(new ApiError('OFFLINE', 0, true))).toBe('Connessione debole');
  });

  it('le code du serveur de test, quand il est faux', () => {
    expect(messageFor('TEST_CODE_INVALID')).toBe(
      'Codice di prova non corretto. Controllalo e riprova.',
    );
  });

  it("l'espace fermé et l'élément disparu ont leur message", () => {
    expect(messageFor('COUPLE_CLOSED')).toBe('Il vostro spazio di coppia è chiuso.');
    expect(messageFor('NOT_FOUND')).toBe("Non c'è più: forse è appena stato eliminato.");
  });

  it('après le verrou, la page de connexion dit pourquoi', () => {
    expect(messageFor('LOCK_SIGNED_OUT')).toBe(
      'Troppi codici non corretti: per sicurezza, accedi di nuovo.',
    );
    expect(messageFor('PIN_RESET')).toBe('Accedi di nuovo: poi potrai scegliere un nuovo codice.');
  });

  it('souvenirs, photo du jour et jardin : un message doux pour chaque refus', () => {
    for (const code of [
      'STORAGE_NOT_CONFIGURED',
      'STORAGE_UNAVAILABLE',
      'MEDIA_QUOTA',
      'MEDIA_RATE',
      'UPLOAD_NOT_FOUND',
      'UPLOAD_EXPIRED',
      'UPLOAD_INCOMPLETE',
      'UPLOAD_FAILED',
      'MEDIA_INVALID',
      'MEDIA_UNREADABLE',
      'DAILY_EXISTS',
      'VIDEO_TOO_LONG',
      'VIDEO_TOO_BIG',
      'VIDEO_FORMAT',
      'CAMERA_PERMISSION',
      'APP_ONLY',
      'SHARE_FAILED',
      'GARDEN_NOT_CONFIGURED',
      'GARDEN_FULL',
    ])
      expect(MESSAGES[code], code).toBeTruthy();
    expect(messageFor('DAILY_EXISTS')).toBe('Hai già condiviso la foto di oggi.');
    expect(messageFor('VIDEO_TOO_LONG')).toBe('Un video può durare al massimo un minuto.');
  });

  it('« Hai un codice? » : each refusal says what is wrong with the code', () => {
    const said = ['CODE_UNKNOWN', 'CODE_USED', 'CODE_OFF', 'CODE_EXPIRED'].map(messageFor);
    expect(said).toEqual([
      'Questo codice non esiste. Controlla le lettere e riprova.',
      'Questo codice è già stato usato.',
      'Questo codice non è più attivo.',
      'Questo codice è scaduto.',
    ]);
  });

  it('Google or Apple does not answer: neither the account nor the network is at fault', () => {
    expect(messageFor('PROVIDER_UNAVAILABLE')).toBe(
      'Il servizio di accesso non risponde in questo momento. Riprova tra poco.',
    );
  });

  it('aucun mot anglais technique', () => {
    for (const text of Object.values(MESSAGES)) {
      for (const word of ['error', 'failed', 'network', 'token']) {
        expect(text.toLowerCase()).not.toContain(word);
      }
    }
  });
});
