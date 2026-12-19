import { describe, expect, it } from 'vitest';
import { displayInviteCode, makeInviteCode, normalizeInviteCode } from './invite-code';

describe('invite codes', () => {
  it('makes a 6-char code starting with the creator initial', () => {
    const c = makeInviteCode('Giulia');
    expect(c).toMatch(/^G[A-Z][0-9]{3}[0-9A-Z]$/);
  });
  it('falls back to N when the name has no letter', () => {
    expect(makeInviteCode('')).toMatch(/^N/);
    expect(makeInviteCode('élodie')).toMatch(/^E/);
  });
  it('never uses ambiguous characters (I, L, O, U)', () => {
    for (let i = 0; i < 200; i++) expect(makeInviteCode('Marco').slice(1)).not.toMatch(/[ILOU]/);
  });
  it('displays like the mockup', () => {
    expect(displayInviteCode('GM214K')).toBe('G&M-214K');
  });
  it('normalizes what the partner types or pastes', () => {
    expect(normalizeInviteCode(' g&m-214k ')).toBe('GM214K');
    expect(normalizeInviteCode('https://noidue.app/invito/GM214K')).toBe('GM214K');
  });
});
