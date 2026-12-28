import { describe, expect, it } from 'vitest';
import type { TodayDTO } from '../api/types';
import { evening } from './fixtures';
import {
  eveningMilestone,
  flameLine,
  flameShort,
  onQuestion,
  questionMeta,
  ritualView,
  tomorrowLine,
} from './rituale';

const base: TodayDTO = evening({ day: '2026-12-26' });
const morning: TodayDTO = { ...base, phase: 'MORNING', question: null };
const moody = (t: TodayDTO): TodayDTO => ({ ...t, mood: { ...t.mood!, mine: 'SERENO' } });
const sealed: TodayDTO = {
  ...moody(base),
  mine: { text: 'La torta caduta.', sealedAt: '2026-12-26T19:40:00Z' },
};
const both: TodayDTO = {
  ...sealed,
  partner: { firstName: 'Marco', hasAnswered: true, text: 'Il traghetto perso.' },
};
const none = { queued: false, opened: false, played: false };
const states = (t: TodayDTO, o = none) => ritualView(t, 'Marco', o).steps.map((s) => s.state);

describe('ritualView: one thing to do at a time', () => {
  it('by day, my weather first; then nothing is asked until the evening', () => {
    const a = ritualView(morning, 'Marco', none);
    expect(a).toMatchObject({
      title: 'Stasera alle 20:30, una domanda per voi due.',
      question: false,
      line: 'Intanto, racconta a Marco come stai.',
      cta: { label: 'Scegli il tuo meteo', action: 'MOOD' },
    });
    expect(states(morning)).toEqual(['now', 'next', 'next']);
    const b = ritualView(moody(morning), 'Marco', none);
    expect(b.cta).toBeNull();
    expect(b.line).toBe('Marco vede il tuo meteo. Alle 20:30 vi avvisiamo noi.');
    expect(states(moody(morning))).toEqual(['done', 'next', 'next']);
  });

  it('the very first evening is announced as such', () => {
    const first = { ...morning, couple: { daysTogether: 1, evenings: 0 } };
    expect(ritualView(first, 'Marco', none)).toMatchObject({
      title: 'Stasera alle 20:30, la vostra prima domanda.',
      line: 'Questo cuore si tesse in due: il tuo meteo dà il colore al tuo filo.',
    });
    expect(ritualView(moody(first), 'Marco', none).line).toBe(
      'Marco vede il tuo meteo. Alle 20:30 vi avvisiamo noi.',
    );
    // Not again after a first evening that nobody answered.
    const second = { ...morning, couple: { daysTogether: 2, evenings: 0 } };
    expect(ritualView(second, 'Marco', none).title).toBe(
      'Stasera alle 20:30, una domanda per voi due.',
    );
  });

  it('on the page of the question, the question is where we are, weather chosen or not', () => {
    const on = (t: TodayDTO, o = none) =>
      onQuestion(ritualView(t, 'Marco', o).steps).map((s) => s.state);
    expect(on(base)).toEqual(['next', 'now', 'next']);
    expect(on(moody(base))).toEqual(['done', 'now', 'next']);
    expect(on(sealed)).toEqual(['done', 'sealed', 'next']);
    expect(on(both)).toEqual(['done', 'now', 'next']);
  });

  it('gives the number and the theme of a question', () => {
    expect(questionMeta({ numero: 77, tema: 'Ricordi' })).toBe('N° 77 · Ricordi');
    expect(ritualView(base, 'Marco', none).meta).toBe(questionMeta(base.question!));
  });

  it('in the evening the question itself is the title, and the ritual starts with the weather', () => {
    const v = ritualView(base, 'Marco', none);
    expect(v).toMatchObject({
      title: 'Qual è il nostro ricordo più buffo?',
      question: true,
      cta: { label: 'Inizia il rituale', action: 'START' },
    });
    expect(states(base)).toEqual(['now', 'next', 'next']);
  });

  it('with my weather chosen, the button is the answer', () => {
    const v = ritualView(moody(base), 'Marco', none);
    expect(v.cta).toEqual({ label: 'Rispondi alla domanda', action: 'ANSWER' });
    expect(v.line).toBe('Una risposta a testa, in segreto. Poi si aprono insieme.');
    expect(states(moody(base))).toEqual(['done', 'now', 'next']);
  });

  it('says when my partner has answered first, never what', () => {
    const t = { ...moody(base), partner: { firstName: 'Marco', hasAnswered: true } };
    const v = ritualView(t, 'Marco', none);
    expect(v.line).toBe('Marco ha già risposto: il suo filo ti aspetta.');
    expect(v.cta?.action).toBe('ANSWER');
  });

  it('once mine is sealed, it waits calmly and offers a small gesture', () => {
    const v = ritualView(sealed, 'Marco', none);
    expect(v).toMatchObject({
      title: 'La tua risposta è sigillata.',
      line: 'Si apre insieme a quella di Marco: ti avvisiamo noi.',
      cta: { label: 'Manda un «Ti penso»', action: 'TI_PENSO', quiet: true },
    });
    expect(states(sealed)).toEqual(['done', 'sealed', 'next']);
  });

  it('an answer kept on the phone is never asked again', () => {
    const v = ritualView(moody(base), 'Marco', { ...none, queued: true });
    expect(v).toMatchObject({
      title: 'La tua risposta è al sicuro.',
      line: 'È salvata sul telefono e parte da sola, appena torna la rete.',
      cta: null,
    });
    expect(states(moody(base), { ...none, queued: true })).toEqual(['done', 'sealed', 'next']);
  });

  it('both in: an invitation to open them, and no word of the answers', () => {
    const v = ritualView(both, 'Marco', none);
    expect(v).toMatchObject({
      title: 'Le vostre risposte sono pronte.',
      cta: { label: 'Scoprite le risposte', action: 'REVEAL' },
    });
    expect(JSON.stringify(v)).not.toContain('traghetto');
    expect(states(both)).toEqual(['done', 'now', 'next']);
  });

  it('once read, a game is offered, never required; then the evening is over', () => {
    const read = { ...none, opened: true };
    const v = ritualView(both, 'Marco', read);
    expect(v).toMatchObject({
      title: 'Anche stasera, insieme.',
      cta: { label: 'Scegliete un gioco', action: 'GAME' },
    });
    expect(states(both, read)).toEqual(['done', 'done', 'now']);
    const end = ritualView(both, 'Marco', { ...read, played: true });
    expect(end).toMatchObject({
      title: 'Per stasera è tutto.',
      line: "Domani alle 20:30 vi aspetta un'altra domanda.",
      cta: { label: 'Rileggete le risposte', action: 'REREAD', quiet: true },
    });
    expect(states(both, { ...read, played: true })).toEqual(['done', 'done', 'done']);
  });

  it('answered without choosing a weather: the weather stays open, nothing blocks', () => {
    const t = { ...sealed, mood: base.mood };
    expect(states(t)).toEqual(['next', 'sealed', 'next']);
  });
});

describe('tomorrowLine', () => {
  it('gives an appointment, at the hour of the couple', () => {
    expect(tomorrowLine('21:15')).toBe("Domani alle 21:15 vi aspetta un'altra domanda.");
  });
});

describe('flameLine', () => {
  it('counts the days, or says how it lights up', () => {
    expect(flameLine(base)).toBe('3 giorni insieme');
    expect(flameLine({ ...base, flame: { ...base.flame!, days: 1 } })).toBe('1 giorno insieme');
    expect(flameLine({ ...base, flame: { ...base.flame!, days: 0 } })).toBe('Si accende stasera');
    expect(flameLine({ ...base, flame: null })).toBe('Si accende stasera');
  });

  it('is short beside the journey, and silent before it lights up', () => {
    expect(flameShort(base)).toBe('3 giorni');
    expect(flameShort({ ...base, flame: { ...base.flame!, days: 1 } })).toBe('1 giorno');
    expect(flameShort({ ...base, flame: null })).toBeNull();
  });
});

describe('eveningMilestone', () => {
  it('speaks rarely, and never of a score', () => {
    expect(eveningMilestone(1)).toBe('La vostra prima serata su Noidue.');
    expect(eveningMilestone(7)).toBe('Sette serate, sette cose in più che sapete di voi.');
    expect(eveningMilestone(8)).toBeNull();
    for (const n of [1, 3, 7, 14, 30, 50, 100, 200, 365]) {
      const line = eveningMilestone(n);
      expect(line).not.toBeNull();
      expect(line).not.toMatch(/!|punt|record|bravi|vinc/i);
    }
  });
});
