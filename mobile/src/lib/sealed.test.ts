import { describe, expect, it } from 'vitest';
import type { TodayDTO } from '../api/types';
import { journey } from './fixtures';
import { domandaState, phaseOf, sealText, veilModel } from './sealed';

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

const answered = (text?: string) =>
  today({ partner: { firstName: 'Marco', hasAnswered: true, ...(text ? { text } : {}) } });

describe('voile scellé', () => {
  it('est le même quoi que le partenaire ait écrit : ni un mot, ni la longueur', () => {
    const model = veilModel(answered(), 'Marco');
    expect(veilModel(answered('Sì.'), 'Marco')).toEqual(model);
    expect(veilModel(answered('SEGRETO '.repeat(400)), 'Marco')).toEqual(model);
    expect(JSON.stringify(veilModel(answered('SEGRETO'), 'Marco'))).not.toContain('SEGRETO');
  });

  it('dit que sa réponse est là, et ce qui l’ouvre', () => {
    expect(veilModel(answered(), 'Marco')).toEqual({
      sealed: true,
      title: 'Marco ha già risposto.',
      line: 'La sua risposta si apre insieme alla tua.',
    });
  });

  it('ou garde sa place', () => {
    expect(veilModel(today({ mine: { text: 'x', sealedAt: '' } }), 'Marco')).toEqual({
      sealed: false,
      title: 'Marco non ha ancora risposto.',
      line: null,
    });
  });

  it('avant de sceller, dit ce qui ne change plus et quand cela s’ouvre', () => {
    expect(sealText(today({}), 'Marco')).toBe(
      'Da qui non si cambia più. Appena Marco avrà risposto, si aprono insieme.',
    );
    expect(sealText(answered(), 'Marco')).toBe(
      'Da qui non si cambia più. Marco ha già risposto: subito dopo si aprono insieme.',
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

describe('où en est la soirée, sur ce téléphone', () => {
  const phone = { ready: true, queued: false, opened: false };

  it('le matin, puis ma réponse, puis la sienne, puis l’ouverture', () => {
    expect(phaseOf('morning', phone)).toBe('morning');
    expect(phaseOf('todo', phone)).toBe('write');
    expect(phaseOf('waiting', phone)).toBe('sealed');
    expect(phaseOf('revealed', phone)).toBe('invited');
    expect(phaseOf('revealed', { ...phone, opened: true })).toBe('open');
  });

  it('ma réponse qui attend le réseau est déjà scellée : le champ ne revient pas', () => {
    expect(phaseOf('todo', { ...phone, queued: true })).toBe('sealed');
  });

  it('ne montre rien tant que le téléphone relit sa mémoire : ni champ, ni invitation', () => {
    for (const state of ['todo', 'waiting', 'revealed'] as const)
      expect(phaseOf(state, { ...phone, ready: false })).toBeNull();
    expect(phaseOf(null, phone)).toBeNull();
    // The morning asks nothing of it.
    expect(phaseOf('morning', { ...phone, ready: false })).toBe('morning');
  });
});
