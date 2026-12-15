import { describe, expect, it } from 'vitest';
import { checkProjects, emptyDrafts, fromState, toPayload } from './projects';

describe('progetti', () => {
  it('aucun projet choisi → Continua désactivé, sans ligne', () => {
    expect(checkProjects(emptyDrafts())).toEqual({ ok: false, hint: '' });
  });

  it('dit quel champ manque, en italien', () => {
    const d = emptyDrafts();
    d.MATRIMONIO = { on: true, nome: '', quando: 'Giugno 2027', passo: '' };
    expect(checkProjects(d)).toEqual({ ok: false, hint: 'Per Matrimonio manca il primo passo.' });
    d.MATRIMONIO = { on: true, nome: '', quando: 'Giugno 2027', passo: 'Visitare la villa' };
    d.ALTRO = { on: true, nome: '', quando: '', passo: 'x' };
    expect(checkProjects(d)).toEqual({ ok: false, hint: 'Per Altro mancano il nome e la data.' });
  });

  it('payload serveur : titre = nom du projet, ou le nom choisi pour Altro', () => {
    const d = emptyDrafts();
    d.STUDI = { on: true, nome: '', quando: 'Settembre 2027', passo: 'Scegliere il corso' };
    d.ALTRO = { on: true, nome: 'Adottare un cane', quando: 'Estate', passo: 'Visitare il canile' };
    expect(checkProjects(d).ok).toBe(true);
    expect(toPayload(d)).toEqual([
      {
        type: 'STUDI',
        title: 'Studio',
        targetLabel: 'Settembre 2027',
        firstStep: 'Scegliere il corso',
      },
      {
        type: 'ALTRO',
        title: 'Adottare un cane',
        targetLabel: 'Estate',
        firstStep: 'Visitare il canile',
      },
    ]);
  });

  it('reprend les projets déjà enregistrés', () => {
    const d = fromState([
      {
        id: '1',
        type: 'CASA',
        title: 'Casa',
        targetLabel: 'Fine 2027',
        firstStep: null,
        targetDate: null,
        goalCents: null,
        savedCents: 0,
        discuss: false,
        steps: [],
      },
    ]);
    expect(d.CASA).toEqual({ on: true, nome: '', quando: 'Fine 2027', passo: '' });
    expect(d.VIAGGIO.on).toBe(false);
  });
});
