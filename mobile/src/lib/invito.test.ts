import { describe, expect, it } from 'vitest';
import { inviteText, viewForJoinError, writeLabel, writeText } from './invito';

describe('invitation (maquette Marco)', () => {
  it('uses the mockup copy when the first name is known', () => {
    expect(inviteText('invite', 'Giulia')).toEqual({
      eyebrow: 'Un invito da Giulia',
      title: 'Giulia ti aspetta',
      lead: 'Il vostro spazio su Noidue è già pronto: una domanda al giorno, solo per voi due.',
    });
    expect(inviteText('expired', 'Giulia').lead).toBe(
      'Gli inviti restano aperti 7 giorni. Chiedi a Giulia di mandartene uno nuovo: basta un tocco.',
    );
    expect(inviteText('full', 'Giulia').lead).toContain('Controlla con Giulia che l');
    const already = inviteText('already', 'Giulia');
    expect(already.title).toBe('Sei già in uno spazio di coppia');
    expect(already.lead).toContain('Per entrare in quello di Giulia, prima esci dal tuo attuale');
    expect(already.note).toBe('Giulia non vede nulla del tuo spazio attuale.');
    expect(writeLabel('Giulia')).toBe('Scrivi a Giulia');
  });

  it('stays correct without a name (a full space reveals nothing)', () => {
    expect(inviteText('invite', null)).toMatchObject({
      eyebrow: 'Un invito su Noidue',
      title: 'Il vostro spazio ti aspetta',
    });
    expect(inviteText('full', null).lead).toContain('Controlla con chi ti ha invitato');
    expect(inviteText('expired', '  ').lead).toContain('Chiedi a chi ti ha invitato');
    expect(inviteText('already', null).lead).toContain('Per entrare in un altro, prima esci');
    expect(inviteText('already', null).note).toBe(
      'Chi ti ha invitato non vede nulla del tuo spazio attuale.',
    );
    expect(writeLabel(null)).toBe('Scrivi su WhatsApp');
  });

  it('never genders the inviter (« basta un tocco », not « le basta »)', () => {
    for (const v of ['invite', 'expired', 'full', 'already', 'missing'] as const) {
      const t = inviteText(v, 'Giulia');
      const all = [t.eyebrow, t.title, t.lead, t.note].join(' ');
      expect(all).not.toMatch(/\b(le|gli) basta\b/);
    }
    for (const v of ['expired', 'full', 'already'] as const)
      expect(writeText(v)).toMatch(/^Ciao! /);
  });

  it('maps a refused join to the state to show', () => {
    expect(viewForJoinError('INVITE_EXPIRED')).toBe('expired');
    expect(viewForJoinError('COUPLE_FULL')).toBe('full');
    expect(viewForJoinError('ALREADY_IN_COUPLE')).toBe('already');
    expect(viewForJoinError('INVITE_NOT_FOUND')).toBe('missing');
    expect(viewForJoinError('OWN_INVITE')).toBe('own');
    expect(viewForJoinError('OFFLINE')).toBeNull();
    expect(viewForJoinError('TOO_MANY_ATTEMPTS')).toBeNull();
  });
});
