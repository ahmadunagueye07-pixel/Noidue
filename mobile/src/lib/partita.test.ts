import { describe, expect, it } from 'vitest';
import type { PartitaDTO, PartitaKind, PartitaRoundDTO } from '../api/types';
import {
  canSeal,
  clock,
  draftFor,
  isWaiting,
  matchLine,
  nextRound,
  pairLabel,
  partBody,
  partitaEnd,
  portraitTheme,
  roundHint,
  roundLabel,
  roundTitle,
  su,
} from './partita';

const room = (short: string): PartitaRoundDTO => ({
  title: short,
  short,
  text: '?',
  opts: ['A', 'B', 'C'],
});

function partita(p: Partial<PartitaDTO> = {}): PartitaDTO {
  return {
    id: 'p1',
    gameId: 'scegli',
    name: 'Scegli tu',
    kind: 'choices',
    day: '2026-12-26',
    state: 'PLAY',
    finished: false,
    rounds: Array.from({ length: 10 }, () => ({ text: 'Cosa scegli?', opts: ['Mare', 'Monti'] })),
    mine: null,
    partnerSealed: false,
    partner: null,
    ...p,
  };
}

const kind = (k: PartitaKind) => partita({ kind: k, rounds: [{ text: '…' }] });

/** The first `same` rounds alike, the others different. */
function played(gameId: string, rounds: PartitaRoundDTO[], same: number): PartitaDTO {
  return partita({
    gameId,
    rounds,
    state: 'OPEN',
    finished: true,
    partnerSealed: true,
    mine: { choices: rounds.map(() => 0) },
    partner: { choices: rounds.map((_, i) => (i < same ? 0 : 1)) },
  });
}

describe('my part, before it is sealed', () => {
  it('one choice per round: goes on to the first one missing, sealed when none is', () => {
    const p = partita();
    const d = draftFor(p, null);
    expect(d.choices).toEqual(Array(10).fill(null));
    expect(nextRound(d)).toBe(0);
    expect(canSeal(p, d)).toBe(false);
    const half = draftFor(p, { choices: [1, 0, 1] });
    expect(nextRound(half)).toBe(3);
    expect(canSeal(p, half)).toBe(false);
    const full = draftFor(p, { choices: Array(10).fill(0) });
    expect(nextRound(full)).toBe(10);
    expect(canSeal(p, full)).toBe(true);
    expect(partBody(p, full)).toEqual({ choices: Array(10).fill(0) });
  });

  it('three words, trimmed; an empty one is not a word', () => {
    const p = kind('words');
    expect(draftFor(p, null).texts).toEqual(['', '', '']);
    expect(canSeal(p, draftFor(p, { texts: ['mare', '  ', 'casa'] }))).toBe(false);
    const d = draftFor(p, { texts: [' mare ', 'pane', 'casa'] });
    expect(canSeal(p, d)).toBe(true);
    expect(partBody(p, d)).toEqual({ texts: ['mare', 'pane', 'casa'] });
  });

  it('two truths and a lie: which one is the lie must be said', () => {
    const p = kind('lie');
    const d = draftFor(p, { texts: ['a', 'b', 'c'] });
    expect(canSeal(p, d)).toBe(false);
    expect(canSeal(p, { ...d, lie: 0 })).toBe(true);
    expect(partBody(p, { ...d, lie: 0 })).toEqual({ texts: ['a', 'b', 'c'], lie: 0 });
  });

  it('one compliment, one drawing', () => {
    expect(draftFor(kind('text'), null).texts).toEqual(['']);
    expect(canSeal(kind('text'), draftFor(kind('text'), { texts: ['Il tuo coraggio'] }))).toBe(
      true,
    );
    const p = kind('drawing');
    expect(canSeal(p, draftFor(p, null))).toBe(false);
    const d = draftFor(p, { drawing: [[1, 2]] });
    expect(canSeal(p, d)).toBe(true);
    expect(partBody(p, d)).toEqual({ drawing: [[1, 2]] });
  });

  it('cards have nothing to seal', () => {
    expect(canSeal(kind('cards'), draftFor(kind('cards'), null))).toBe(false);
  });

  it('says where I am, and what to do', () => {
    expect(roundLabel(partita(), 2)).toBe('Scelta 3 di 10');
    const about = (a: 'ME' | 'PARTNER') =>
      roundHint(partita({ gameId: 'quanto', rounds: [{ text: '?', about: a }] }), 0, 'Marco');
    expect(about('ME')).toBe('Rispondi per te: Marco proverà a indovinare.');
    expect(about('PARTNER')).toBe('Cosa risponderebbe Marco? Vai a intuito.');
  });

  it('looks for my partner’s part only while it is missing', () => {
    expect(isWaiting(partita())).toBe(false);
    expect(isWaiting(partita({ state: 'WAIT' }))).toBe(true);
    expect(isWaiting(partita({ state: 'GUESS' }))).toBe(false);
    expect(isWaiting(partita({ state: 'OPEN', finished: false }))).toBe(true);
    expect(isWaiting(partita({ state: 'OPEN', finished: true }))).toBe(false);
  });
});

describe('discovering it together', () => {
  it('Quanto mi conosci: whose answer it is, never a fault', () => {
    const rounds: PartitaRoundDTO[] = (['ME', 'PARTNER', 'ME'] as const).map((about) => ({
      text: '?',
      opts: ['A', 'B'],
      about,
    }));
    const p = played('quanto', rounds, 2);
    expect(matchLine(p, 0, 'Marco')).toEqual({ same: true, text: 'Marco ti conosce bene.' });
    expect(matchLine(p, 1, 'Marco')).toEqual({ same: true, text: 'Hai indovinato.' });
    expect(matchLine(p, 2, 'Marco')).toEqual({
      same: false,
      text: "Qui c'è una storia da raccontarsi.",
    });
  });

  it('one common result, never one against the other', () => {
    const ten = Array.from({ length: 10 }, () => ({ text: '?', opts: ['A', 'B'] }));
    const met = (id: string, n: number) => partitaEnd(played(id, ten, n)).met;
    expect(met('quanto', 7)).toBe('Insieme ne avete indovinate 7 su 10.');
    expect(met('quanto', 1)).toBe('Insieme ne avete indovinata 1 su 10.');
    expect(met('quanto', 0)).toBe('Dieci risposte tutte da scoprire.');
    expect(met('scegli', 6)).toBe('Stessa scelta 6 volte su 10.');
    expect(met('scegli', 1)).toBe('Stessa scelta 1 volta su 10.');
    expect(met('scegli', 0)).toBe('Dieci scelte diverse: vi completate.');
    expect(met('scegli', 10)).toBe('Stessa scelta, tutte e dieci le volte.');
    for (const id of ['quanto', 'scegli'])
      for (let n = 0; n <= 10; n++)
        expect(JSON.stringify(partitaEnd(played(id, ten, n)))).not.toMatch(
          /sbagliat|errat|solo|pers|punt/i,
        );
  });

  it('Casa dei sogni: where you meet, and what to talk about', () => {
    const rooms = ['la cucina', 'la stanza in più', 'la vista', 'il giardino', "l'ingresso"].map(
      room,
    );
    expect(partitaEnd(played('casa', rooms, 2))).toEqual({
      title: 'La vostra casa dei sogni',
      met: 'Vi ritrovate sulla cucina e sulla stanza in più.',
      talk: "Da raccontarvi a voce: la vista, il giardino e l'ingresso.",
    });
    expect(partitaEnd(played('casa', rooms, 0))).toMatchObject({
      met: 'Cinque scelte diverse: cinque bei temi per stasera.',
      talk: null,
    });
    expect(partitaEnd(played('casa', rooms, 5))).toMatchObject({
      met: 'Stessa scelta in tutte e cinque le stanze.',
      talk: null,
    });
  });

  it('Due verità e una bugia: both lies told in one sentence', () => {
    const end = (mine: number, partner: number) =>
      partitaEnd(
        partita({
          gameId: 'verita',
          kind: 'lie',
          state: 'OPEN',
          finished: true,
          second: { mine, partner, lies: { mine: 0, partner: 2 } },
        }),
      ).met;
    expect(end(2, 0)).toBe('Due bugie, tutte e due scoperte.');
    expect(end(2, 1)).toBe('Una bugia scoperta, una ben nascosta.');
    expect(end(1, 0)).toBe('Una bugia scoperta, una ben nascosta.');
    expect(end(1, 1)).toBe('Due bugie, e nessuna scoperta: che talento.');
  });
});

describe('small things', () => {
  it('« o » is followed by a small letter, except before a name', () => {
    expect(pairLabel(['Dire «ti amo»', 'Sentirselo dire'])).toBe('Dire «ti amo» o sentirselo dire');
    expect(pairLabel(['Natale con tutta la famiglia', 'Natale in viaggio'])).toBe(
      'Natale con tutta la famiglia o Natale in viaggio',
    );
    expect(pairLabel(['Ferragosto in spiaggia', 'Ferragosto al fresco'])).toBe(
      'Ferragosto in spiaggia o Ferragosto al fresco',
    );
  });

  it('what a round is about: the pair, the room, or the question', () => {
    expect(roundTitle(partita(), 0)).toBe('Mare o monti');
    expect(roundTitle(partita({ gameId: 'casa', rounds: [room('la cucina')] }), 0)).toBe(
      'la cucina',
    );
    expect(roundTitle(partita({ gameId: 'quanto', rounds: [{ text: 'Il caffè?' }] }), 0)).toBe(
      'Il caffè?',
    );
  });

  it('the theme of both portraits, without a name', () => {
    expect(portraitTheme('Marco mentre balla.', 'Marco')).toBe('mentre balla.');
    expect(portraitTheme("Marco, così com'è adesso.", 'Marco')).toBe("così com'è adesso.");
    // A name changed since: the whole line, never half a word.
    expect(portraitTheme('Marco mentre balla.', 'Luca')).toBe('Marco mentre balla.');
  });

  it('su + article', () => {
    expect(su('la vista')).toBe('sulla vista');
    expect(su('il giardino')).toBe('sul giardino');
    expect(su("l'ingresso")).toBe("sull'ingresso");
    expect(su('lo studio')).toBe('sullo studio');
    expect(su('casa')).toBe('su casa');
  });

  it('a timer', () => {
    expect(clock(120)).toBe('2:00');
    expect(clock(65)).toBe('1:05');
    expect(clock(0)).toBe('0:00');
  });
});
