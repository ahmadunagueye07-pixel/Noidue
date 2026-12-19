import { describe, expect, it } from 'vitest';
import { journeyView } from './journey';
import { journey, STEPS } from './fixtures';

describe('il vostro percorso', () => {
  it('maquette « percorso aperto » : giorno 3 di 7, la tappa di stasera', () => {
    const v = journeyView(journey());
    expect(v.dayLabel).toBe('giorno 3 di 7');
    expect(v.dots).toEqual(['done', 'done', 'tonight', 'todo', 'todo', 'todo', 'todo']);
    expect(v.todayLabel).toBe('La tappa di stasera');
    expect(v.todayText).toBe('Ditevi un momento della settimana che vi ha fatto bene.');
    expect(v.rows[2]).toEqual({
      n: 3,
      t: 'Mi è piaciuto quando…',
      d: STEPS[2]!.d,
      state: 'tonight',
    });
    expect(v.canMark).toBe(true);
    expect(v.lastEvening).toBe(false);
    expect(v.recap).toBeNull();
    expect(v.next).toEqual({
      date: '17 dicembre',
      title: 'Casa nostra',
      why: 'Lo abbiamo scelto pensando ai vostri progetti.',
    });
  });

  it('once tonight is done: tomorrow evening, and no more button', () => {
    const v = journeyView(journey({ doneDays: [0, 1, 2] }));
    expect(v.todayLabel).toBe('Fatta. Domani sera');
    expect(v.todayText).toBe(STEPS[3]!.d);
    expect(v.canMark).toBe(false);
    expect(v.dots[2]).toBe('done');
  });

  it('a missed evening stays empty, never ticked', () => {
    const v = journeyView(journey({ dayIndex: 3, doneDays: [0, 2] }));
    expect(v.dots).toEqual(['done', 'todo', 'done', 'tonight', 'todo', 'todo', 'todo']);
  });

  it('maquette « percorso completato » : the recap, with the phrase kept', () => {
    const v = journeyView(
      journey({ dayIndex: 6, doneDays: [0, 1, 2, 3, 4, 5, 6], phrase: 'Mi hai aspettata.' }),
    );
    expect(v.dayLabel).toBe('completato');
    expect(v.todayLabel).toBe('Il vostro riepilogo è pronto');
    expect(v.todayText).toBe('7 sere su 7, insieme. Rileggetelo prima di cominciare Casa nostra.');
    expect(v.recap).toEqual({ line: '7 sere su 7, insieme.', phrase: 'Mi hai aspettata.' });
    expect(v.dots.every((d) => d === 'done')).toBe(true);
    expect(v.canMark).toBe(false);
  });

  it('a week with missed evenings is told as it was', () => {
    const v = journeyView(journey({ dayIndex: 6, doneDays: [0, 2, 6] }));
    expect(v.recap?.line).toBe('3 sere su 7, insieme.');
  });

  it('the last evening, not yet done: the phrase can be written', () => {
    const v = journeyView(journey({ dayIndex: 6, doneDays: [0] }));
    expect(v.lastEvening).toBe(true);
    expect(v.canMark).toBe(true);
    expect(v.todayText).toBe(STEPS[6]!.d);
  });

  it('a generic theme does not claim to come from the projects', () => {
    const v = journeyView(
      journey({ next: { title: 'Gratitudine', startDay: '2027-01-02', fromProject: false } }),
    );
    expect(v.next).toEqual({ date: '2 gennaio', title: 'Gratitudine', why: null });
  });
});
