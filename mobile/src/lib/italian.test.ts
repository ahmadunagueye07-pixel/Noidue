import { describe, expect, it } from 'vitest';
import { aPartner, diPartner, eNome } from './italian';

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

describe('due nomi insieme', () => {
  it.each([
    ['Marco', 'e Marco'],
    ['Elena', 'ed Elena'],
    ['Èlia', 'ed Èlia'],
    ['Anna', 'e Anna'],
    ['il tuo partner', 'e il tuo partner'],
  ])('%s: « %s »', (name, said) => expect(eNome(name)).toBe(said));
});
