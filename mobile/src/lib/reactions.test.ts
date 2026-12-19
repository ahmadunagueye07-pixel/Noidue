import { describe, expect, it } from 'vitest';
import { archiveHeader, nextReaction, partnerReactionLine, REACTIONS } from './reactions';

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
});
