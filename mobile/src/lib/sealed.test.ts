import { describe, expect, it } from 'vitest';
import type { TodayDTO } from '../api/types';
import { journey } from './fixtures';
import { VEIL_HEIGHT, domandaState, veilModel } from './sealed';

function today(p: Partial<TodayDTO>): TodayDTO {
  return {
    day: '2026-12-15',
    phase: 'EVENING',
    ritualTime: '20:30',
    question: { numero: 128, tema: 'Futuro', testo: 'Q?' },
    mine: null,
    partner: { firstName: 'Marco', hasAnswered: false },
    mood: null,
    tiPenso: null,
    flame: null,
    couple: { daysTogether: 3, evenings: 0 },
    week: [],
    lastHeart: null,
    journey: journey(),
    sentence: null,
    ...p,
  };
}

describe('voile scellé', () => {
  it('même hauteur, quel que soit l’état', () => {
    const states = [
      today({}),
      today({ partner: { firstName: 'Marco', hasAnswered: true } }),
      today({
        mine: { text: 'x', sealedAt: '' },
        partner: { firstName: 'Marco', hasAnswered: false },
      }),
    ];
    for (const t of states) expect(veilModel(t, 'Marco').height).toBe(VEIL_HEIGHT);
  });

  it('ne transporte jamais de texte de réponse, même si on lui en donne', () => {
    const leaky = today({ partner: { firstName: 'Marco', hasAnswered: true, text: 'SEGRETO' } });
    expect(JSON.stringify(veilModel(leaky, 'Marco'))).not.toContain('SEGRETO');
  });

  it('textes du verrou de la maquette', () => {
    expect(veilModel(today({}), 'Marco').lockText).toBe(
      'Marco non ha ancora risposto. Le risposte si aprono insieme, quando ci sono entrambe.',
    );
    expect(
      veilModel(today({ partner: { firstName: 'Marco', hasAnswered: true } }), 'Marco'),
    ).toMatchObject({
      lockText: 'La risposta di Marco è qui, ma resta chiusa finché non rispondi anche tu.',
      count: 1,
    });
    expect(veilModel(today({ mine: { text: 'x', sealedAt: '' } }), 'Marco').lockText).toBe(
      'Marco non ha ancora risposto. Ti avvisiamo appena lo fa.',
    );
  });

  it('état de l’écran', () => {
    expect(domandaState(today({ phase: 'MORNING', question: null }))).toBe('morning');
    expect(domandaState(today({}))).toBe('todo');
    expect(domandaState(today({ mine: { text: 'x', sealedAt: '' } }))).toBe('waiting');
    expect(
      domandaState(
        today({
          mine: { text: 'x', sealedAt: '' },
          partner: { firstName: 'M', hasAnswered: true, text: 'y' },
        }),
      ),
    ).toBe('revealed');
  });
});
