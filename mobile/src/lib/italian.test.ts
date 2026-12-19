import { describe, expect, it } from 'vitest';
import { aPartner, diPartner } from './italian';

describe('preposizioni col nome del partner', () => {
  it('con un nome', () => {
    expect(diPartner('Marco')).toBe('di Marco');
    expect(aPartner('Marco')).toBe('a Marco');
  });
  it('senza nome: preposizione articolata', () => {
    expect(diPartner('  ')).toBe('del tuo partner');
    expect(aPartner(null)).toBe('al tuo partner');
  });
});
