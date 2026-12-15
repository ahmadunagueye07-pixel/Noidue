import { describe, expect, it } from 'vitest';
import { formatItalianDate, greeting, shortItalianDate } from './dates';

describe('dates', () => {
  it('data italiana per esteso', () => {
    expect(formatItalianDate('2026-12-12')).toBe('Sabato 12 dicembre');
    expect(formatItalianDate('2026-12-15')).toBe('Martedì 15 dicembre');
    expect(formatItalianDate('2027-01-01')).toBe('Venerdì 1 gennaio');
  });
  it('data breve per l’archivio', () => {
    expect(shortItalianDate('2026-12-12')).toBe('12 dic');
  });
  it('saluto secondo l’ora', () => {
    expect(greeting(8)).toBe('Buongiorno');
    expect(greeting(13)).toBe('Buon pomeriggio');
    expect(greeting(17)).toBe('Buon pomeriggio');
    expect(greeting(18)).toBe('Buonasera');
    expect(greeting(20)).toBe('Buonasera');
    expect(greeting(2)).toBe('Buonasera');
  });
});
