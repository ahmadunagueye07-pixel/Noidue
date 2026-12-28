import { describe, expect, it } from 'vitest';
import {
  archiveHeader,
  myReactionLine,
  nextReaction,
  partnerReactionLine,
  pastEvening,
  REACTIONS,
} from './reactions';

describe('reazioni', () => {
  it('four reactions, each with its own words', () => {
    expect(REACTIONS.map((r) => r.kind)).toEqual(['CUORE', 'ANCHIO', 'SORRISO', 'GRAZIE']);
    expect(new Set(REACTIONS.map((r) => r.label)).size).toBe(4);
  });

  it('tapping the same one again takes it back', () => {
    expect(nextReaction(null, 'CUORE')).toBe('CUORE');
    expect(nextReaction('CUORE', 'ANCHIO')).toBe('ANCHIO');
    expect(nextReaction('ANCHIO', 'ANCHIO')).toBeNull();
  });

  it("the partner's reaction, under my answer", () => {
    expect(partnerReactionLine('Marco', 'ANCHIO')).toBe("Marco ha reagito: «Anch'io»");
    expect(partnerReactionLine('Marco', null)).toBeNull();
  });

  it('mine, under theirs, when an evening is read again', () => {
    expect(myReactionLine('CUORE')).toBe('Hai reagito: «Che bello»');
    expect(myReactionLine(null)).toBeNull();
  });
});

describe('archivio', () => {
  it('counts the questions written together and the series (mockup: 127 domande)', () => {
    expect(archiveHeader({ together: 127, streak: 12 })).toEqual({
      together: '127 domande, scritte a quattro mani.',
      streak: 'Serie: 12 sere di fila, insieme.',
    });
    expect(archiveHeader({ together: 1, streak: 1 })).toEqual({
      together: '1 domanda, scritta a quattro mani.',
      streak: 'Serie: la prima sera insieme. Domani si continua.',
    });
    expect(archiveHeader({ together: 0, streak: 0 })).toEqual({ together: null, streak: null });
  });

  it('offers to read again only what is there to read', () => {
    expect(pastEvening({ mine: 'a', partner: 'b' })).toEqual({
      left: 'both',
      row: 'Rileggi',
      foot: 'Risposte sigillate, da rileggere quando volete.',
    });
    expect(pastEvening({ mine: 'a' })).toEqual({
      left: 'mine',
      row: 'Rileggi la tua',
      foot: "Quella sera c'è solo la tua risposta.",
    });
    // Also when only my partner answered: the app never says so (golden rule).
    expect(pastEvening({})).toEqual({
      left: 'none',
      row: 'Rimasta in sospeso',
      foot: 'Questa domanda è rimasta in sospeso. Potete sempre parlarne a voce, stasera.',
    });
  });
});
