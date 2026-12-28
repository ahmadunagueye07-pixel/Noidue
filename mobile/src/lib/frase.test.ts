import { describe, expect, it } from 'vitest';
import type { SentenceDTO } from '../api/types';
import { evening } from './fixtures';
import {
  afterEvening,
  canSeal,
  fraseError,
  invitation,
  leftLine,
  noteUnder,
  oneLine,
  sealText,
  sentenceState,
  signature,
  starterShown,
  weekCard,
  whoWrites,
} from './frase';

const sentence = (p: Partial<SentenceDTO> = {}): SentenceDTO => ({
  week: '2026-12-28',
  first: true,
  starter: 'Quando torni a casa, io',
  mine: null,
  partnerSealed: false,
  whole: null,
  ...p,
});
const END = { first: false, starter: 'perché tu' };
const WHOLE = {
  mine: "metto su l'acqua per la pasta",
  partnerSealed: true,
  whole: {
    text: "Quando torni a casa, io metto su l'acqua per la pasta, perché tu hai sempre qualcosa da raccontarmi.",
    day: '2026-12-30',
  },
};

describe('una frase in due', () => {
  it('is to write, then awaited, then whole', () => {
    expect(sentenceState(sentence())).toBe('write');
    expect(sentenceState(sentence({ partnerSealed: true }))).toBe('write');
    expect(sentenceState(sentence({ mine: 'metto su la musica' }))).toBe('waiting');
    expect(sentenceState(sentence(WHOLE))).toBe('whole');
  });

  it('says who writes what', () => {
    expect(whoWrites(sentence(), 'Marco')).toBe("A te l'inizio, a Marco la fine.");
    expect(whoWrites(sentence(END), 'Giulia')).toBe("A te la fine, a Giulia l'inizio.");
    expect(whoWrites(sentence(), '')).toBe("A te l'inizio, al tuo partner la fine.");
  });

  it('gives each person their own first words, and only those', () => {
    expect(starterShown(sentence())).toBe('Quando torni a casa, io…');
    expect(starterShown(sentence(END))).toBe('…perché tu…');
  });

  it('is signed by both, the one who opened the space first', () => {
    expect(signature('left', 'Giulia', 'Marco', '2026-12-30')).toBe(
      'Giulia e Marco, mercoledì 30 dicembre',
    );
    expect(signature('right', 'Marco', 'Giulia', '2026-12-30')).toBe(
      'Giulia e Marco, mercoledì 30 dicembre',
    );
    expect(signature('left', 'Marco', 'Elena', '2026-12-30')).toBe(
      'Marco ed Elena, mercoledì 30 dicembre',
    );
  });

  it.each([
    ['left', 'Giulia', '', 'Giulia e il tuo partner'],
    ['right', 'Giulia', '', 'Il tuo partner e Giulia'],
    ['left', '', 'Marco', 'Tu e Marco'],
    ['right', '', 'Marco', 'Marco e tu'],
  ] as const)('is signed even without a first name (%s, « %s », « %s »)', (side, me, them, who) =>
    expect(signature(side, me, them, '2026-12-30')).toBe(`${who}, mercoledì 30 dicembre`),
  );
});

describe('la mia metà, mentre la scrivo', () => {
  it('stays on one line, whatever is typed or pasted', () => {
    expect(oneLine('metto su\nla  musica\u2028piano')).toBe('metto su la musica piano');
    expect(oneLine(' metto')).toBe('metto');
    // The space that is being typed stays: the next word follows it.
    expect(oneLine('metto ')).toBe('metto ');
  });

  it('can be sealed as soon as there is a word in it', () => {
    // As on the server (sentence-content.ts): marks alone are not a half.
    for (const text of ['', ' ', '…', '?!', ' - ', '.,;:', '— –'])
      expect(canSeal(text), JSON.stringify(text)).toBe(false);
    for (const text of ['sì', '!!a', '(piano)', '🙂', 'a.', '4'])
      expect(canSeal(text), JSON.stringify(text)).toBe(true);
  });

  it('counts the letters only when few are left', () => {
    expect(leftLine('a'.repeat(35))).toBeNull();
    expect(leftLine('a'.repeat(36))).toBe('Ancora 10 caratteri');
    expect(leftLine('a'.repeat(45))).toBe('Ancora 1 carattere');
    expect(leftLine('a'.repeat(46))).toBe('Lo spazio è finito: va bene così.');
  });

  it('says what the other one does not know, until few letters are left', () => {
    expect(noteUnder(sentence(), 'Marco', 'metto')).toBe('Marco la finirà senza averla letta.');
    expect(noteUnder(sentence(END), 'Giulia', '')).toBe(
      'Non sai come comincia: è questo il bello.',
    );
    expect(noteUnder(sentence(), '', '')).toBe('Il tuo partner la finirà senza averla letta.');
    expect(noteUnder(sentence(), 'Marco', 'a'.repeat(45))).toBe('Ancora 1 carattere');
  });

  it('says before sealing that it is for good, and what comes next', () => {
    expect(sealText(sentence(), 'Marco')).toBe(
      'Da qui non si cambia più. Appena Marco avrà scritto la sua, la frase si apre intera.',
    );
    expect(sealText(sentence({ ...END, partnerSealed: true }), 'Giulia')).toBe(
      'Da qui non si cambia più. La metà di Giulia ti aspetta: subito dopo si aprono insieme.',
    );
    expect(sealText(sentence({ partnerSealed: true }), '')).toContain('La metà del tuo partner');
  });

  it('has its own words for what the server refuses', () => {
    expect(fraseError('ALREADY_SEALED')).toBe('La tua metà è già al sicuro.');
    expect(fraseError('NOT_YET')).toContain('mercoledì');
    expect(fraseError('INVALID_DAY')).toContain('mercoledì');
    // The others are said as everywhere in the app.
    expect(fraseError('OFFLINE')).toContain('Connessione');
  });
});

describe("l'invito su Oggi", () => {
  const tonight = evening({ day: '2026-12-31', sentence: sentence() });
  const answered = { ...tonight, mine: { text: 'x', sealedAt: '' } };
  const ask = (t: typeof tonight, o: { read?: boolean; queued?: boolean } = {}) =>
    invitation(t, 'Marco', { read: false, queued: false, ...o });

  it('comes with my half to write', () => {
    expect(ask(answered)).toEqual({
      title: 'La frase a metà',
      line: "A te l'inizio, a Marco la fine.",
    });
  });

  it("says when the partner's half is waiting", () => {
    expect(ask({ ...answered, sentence: sentence({ partnerSealed: true }) })).toEqual({
      title: 'La frase a metà',
      line: 'Marco ha scritto la sua metà: aspetta la tua.',
    });
  });

  it("lets tonight's question go first", () => {
    expect(ask(tonight)).toBeNull();
    // An answer that waits for the network is an answer.
    expect(ask(tonight, { queued: true })).not.toBeNull();
    // By day nothing else is asked.
    expect(ask({ ...tonight, phase: 'MORNING', question: null })).not.toBeNull();
  });

  it('comes back once, when the sentence is whole', () => {
    const whole = { ...tonight, sentence: sentence(WHOLE) };
    expect(ask(whole)).toEqual({
      title: 'La vostra frase è intera',
      line: 'Due metà, una frase: leggetela insieme.',
    });
    expect(ask(whole, { read: true })).toBeNull();
  });

  it('says nothing when there is nothing for me to do', () => {
    expect(ask({ ...answered, sentence: null })).toBeNull();
    expect(ask({ ...answered, sentence: sentence({ mine: 'metto su la musica' }) })).toBeNull();
  });
});

describe('dopo le risposte, in Domanda', () => {
  it('leads to my half, then to the whole sentence', () => {
    expect(afterEvening(sentence(), 'Marco', false)).toEqual({
      line: "E una frase da scrivere in due: a te l'inizio.",
      button: 'Scrivi la tua metà',
    });
    expect(afterEvening(sentence(END), 'Giulia', false)?.line).toBe(
      'E una frase da scrivere in due: a te la fine.',
    );
    expect(afterEvening(sentence({ partnerSealed: true }), 'Marco', false)).toEqual({
      line: 'Marco ha già scritto la sua metà della frase: manca la tua.',
      button: 'Scrivi la tua metà',
    });
    expect(afterEvening(sentence(WHOLE), 'Marco', false)).toEqual({
      line: 'E la vostra frase è intera.',
      button: 'Scopritela',
    });
  });

  it('leaves the evening alone otherwise', () => {
    expect(afterEvening(null, 'Marco', false)).toBeNull();
    expect(afterEvening(sentence({ mine: 'x' }), 'Marco', false)).toBeNull();
    expect(afterEvening(sentence(WHOLE), 'Marco', true)).toBeNull();
  });
});

describe('sotto il cuore della settimana', () => {
  it('writes, waits, invites, then keeps the sentence', () => {
    expect(weekCard(sentence(), 'Marco', false)).toEqual({
      title: 'La frase a metà',
      line: "A te l'inizio, a Marco la fine.",
      button: 'Scrivi la tua metà',
      text: null,
    });
    expect(weekCard(sentence({ mine: 'metto su la musica' }), 'Marco', false)).toEqual({
      title: 'La frase a metà',
      line: 'La tua metà è sigillata. Appena Marco avrà scritto la sua, si apre intera.',
      button: null,
      text: null,
    });
    // Never the sentence itself before it was opened: it is discovered on its own page.
    expect(weekCard(sentence(WHOLE), 'Marco', false)).toEqual({
      title: 'La vostra frase è intera',
      line: 'Due metà, una frase: leggetela insieme.',
      button: 'Scopritela',
      text: null,
    });
    expect(weekCard(sentence(WHOLE), 'Marco', true)).toEqual({
      title: 'La vostra frase',
      line: 'Mercoledì 30 dicembre',
      button: null,
      text: WHOLE.whole.text,
    });
  });
});
