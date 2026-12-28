import { describe, expect, it } from 'vitest';
import type { LifeProjectDTO } from '../api/types';
import {
  checkProjects,
  emptyDrafts,
  formIds,
  projectsLine,
  projectWhen,
  removedIds,
  talkLine,
  toPayload,
} from './projects';

function project(over: Partial<LifeProjectDTO>): LifeProjectDTO {
  return {
    id: 'p',
    type: 'CASA',
    title: 'Casa',
    targetLabel: null,
    firstStep: null,
    targetDate: null,
    goalCents: null,
    savedCents: 0,
    discuss: false,
    steps: [],
    ...over,
  };
}

describe('progetti', () => {
  it('aucun projet choisi → Continua désactivé, sans ligne', () => {
    expect(checkProjects(emptyDrafts())).toEqual({ ok: false, hint: '' });
  });

  it('la data et le premier pas sont facultatifs : choisir un projet suffit', () => {
    const d = emptyDrafts();
    d.MATRIMONIO = { on: true, nome: '', quando: '', passo: '' };
    expect(checkProjects(d)).toEqual({ ok: true, hint: '' });
    d.VIAGGIO = { on: true, nome: '', quando: '   ', passo: 'Scegliere tre mete' };
    expect(checkProjects(d)).toEqual({ ok: true, hint: '' });
  });

  it('Altro demande seulement un nom, en italien', () => {
    const d = emptyDrafts();
    d.ALTRO = { on: true, nome: '  ', quando: 'Estate', passo: 'x' };
    expect(checkProjects(d)).toEqual({ ok: false, hint: 'Per Altro manca il nome.' });
  });

  it('un champ laissé vide ne part pas au serveur', () => {
    const d = emptyDrafts();
    d.CASA = { on: true, nome: '', quando: ' ', passo: '' };
    d.BEBE = { on: true, nome: '', quando: '', passo: 'Parlarne a cena' };
    expect(toPayload(d)).toEqual([
      { type: 'CASA', title: 'Casa' },
      { type: 'BEBE', title: 'Bebè', firstStep: 'Parlarne a cena' },
    ]);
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

  it('removes only what this form created and then switched off', () => {
    const saved = [
      project({ id: 'casa-1', type: 'CASA' }),
      project({ id: 'viaggio-1', type: 'VIAGGIO' }),
      project({ id: 'casa-2', type: 'CASA' }),
      // Saved by the partner at the same moment: never this form's to delete.
      project({ id: 'bebe-partner', type: 'BEBE' }),
    ];
    const mine = formIds({}, saved, ['CASA', 'VIAGGIO'], ['casa-1', 'viaggio-1']);
    expect(mine).toEqual({ CASA: 'casa-1', VIAGGIO: 'viaggio-1' });
    const d = emptyDrafts();
    d.CASA = { on: true, nome: '', quando: 'Fine 2027', passo: 'Budget' };
    expect(removedIds(d, mine)).toEqual(['viaggio-1']);
    d.CASA.on = false;
    expect(removedIds(d, mine).sort()).toEqual(['casa-1', 'viaggio-1']);
    expect(removedIds(emptyDrafts(), {})).toEqual([]);
  });

  it('never claims a project the partner created first, even of the same type', () => {
    // Giulia saved Viaggio a moment before: the server only updated it for Marco.
    const saved = [
      project({ id: 'viaggio-giulia', type: 'VIAGGIO' }),
      project({ id: 'casa-marco', type: 'CASA' }),
    ];
    const mine = formIds({}, saved, ['VIAGGIO', 'CASA'], ['casa-marco']);
    expect(mine).toEqual({ CASA: 'casa-marco' });
    const d = emptyDrafts();
    expect(removedIds(d, mine)).toEqual(['casa-marco']);

    // A later save keeps what this form created before (now only updated).
    expect(formIds(mine, saved, ['CASA'], [])).toEqual({ CASA: 'casa-marco' });
    // A type switched off and sent no more is forgotten.
    expect(formIds(mine, saved, ['VIAGGIO'], [])).toEqual({});
  });
});

describe('progetti di Giulia, visti da Marco', () => {
  it('shows when, as written, or the exact date', () => {
    expect(projectWhen(project({ targetLabel: 'giugno 2027' }))).toBe('Giugno 2027');
    expect(projectWhen(project({ targetLabel: '  Tra circa 18 mesi ' }))).toBe('Tra circa 18 mesi');
    expect(projectWhen(project({ targetDate: '2027-01-07' }))).toBe('7 gennaio 2027');
    expect(projectWhen(project({ targetLabel: ' ' }))).toBeNull();
  });

  it('turns doubts into evening questions, without promising tonight', () => {
    expect(talkLine([])).toBe(
      'Quello che non ti convince diventa una domanda per la sera, non un no.',
    );
    expect(talkLine(['Bebè'])).toBe(
      'La prossima domanda della sera sarà su Bebè, per parlarne con calma.',
    );
    expect(talkLine(['Bebè', 'Matrimonio — Siena'])).toBe(
      'Le prossime domande della sera saranno su Bebè e Matrimonio, una alla volta.',
    );
    expect(talkLine(['Bebè', 'Casa nostra', 'Viaggio — Lisbona'])).toBe(
      'Le prossime domande della sera saranno su Bebè, Casa nostra e Viaggio, una alla volta.',
    );
  });

  it('sums up the projects for « Il vostro inizio »', () => {
    expect(projectsLine(0, 0)).toBe('Più avanti, in Noi');
    expect(projectsLine(1, 0)).toBe('Uno, insieme');
    expect(projectsLine(2, 0)).toBe('Tutti e due, insieme');
    expect(projectsLine(3, 0)).toBe('Tutti e tre, insieme');
    expect(projectsLine(4, 0)).toBe('Tutti e 4, insieme');
    expect(projectsLine(4, 1)).toBe('3 insieme · 1 da parlarne');
    expect(projectsLine(2, 2)).toBe('2 da parlarne');
  });
});
