// Passo 3 · I vostri progetti di vita : brouillons, validation, envoi.
import type { LifeProjectDTO, ProjectType } from '../api/types';

export interface ProjectDef {
  type: ProjectType;
  name: string;
  phQ: string;
  phP: string;
}

export const PROJECTS: ProjectDef[] = [
  { type: 'MATRIMONIO', name: 'Matrimonio', phQ: 'Es. estate 2028', phP: 'Es. scegliere il luogo' },
  {
    type: 'VIAGGIO',
    name: 'Viaggio',
    phQ: 'Es. maggio 2027',
    phP: 'Es. scegliere tre destinazioni insieme',
  },
  { type: 'CASA', name: 'Casa', phQ: 'Es. fine 2027', phP: 'Es. fissare budget e zona' },
  {
    type: 'BEBE',
    name: 'Bebè',
    phQ: 'Es. tra circa 18 mesi',
    phP: 'Es. parlarne con calma, a cena',
  },
  { type: 'STUDI', name: 'Studio', phQ: 'Es. settembre 2027', phP: 'Es. scegliere il corso' },
  {
    type: 'NUOVA_VITA',
    name: 'Nuova vita',
    phQ: 'Es. primavera 2027',
    phP: 'Es. fare una lista di città',
  },
  {
    type: 'ALTRO',
    name: 'Altro',
    phQ: "Es. entro l'estate",
    phP: 'Es. parlarne domenica a pranzo',
  },
];

export interface Draft {
  on: boolean;
  nome: string;
  quando: string;
  passo: string;
}

export type Drafts = Record<ProjectType, Draft>;

export function emptyDrafts(): Drafts {
  return Object.fromEntries(
    PROJECTS.map((p) => [p.type, { on: false, nome: '', quando: '', passo: '' }]),
  ) as Drafts;
}

export function fromState(projects: LifeProjectDTO[]): Drafts {
  const d = emptyDrafts();
  for (const p of projects) {
    d[p.type] = {
      on: true,
      nome: p.type === 'ALTRO' ? p.title : '',
      quando: p.targetLabel ?? '',
      passo: p.firstStep ?? '',
    };
  }
  return d;
}

export function checkProjects(d: Drafts): { ok: boolean; hint: string } {
  const chosen = PROJECTS.filter((p) => d[p.type].on);
  if (!chosen.length) return { ok: false, hint: '' };
  for (const p of chosen) {
    const v = d[p.type];
    const miss: string[] = [];
    if (p.type === 'ALTRO' && !v.nome.trim()) miss.push('il nome');
    if (!v.quando.trim()) miss.push('la data');
    if (!v.passo.trim()) miss.push('il primo passo');
    if (miss.length) {
      const what =
        miss.length === 1 ? miss[0] : `${miss.slice(0, -1).join(', ')} e ${miss[miss.length - 1]}`;
      return { ok: false, hint: `Per ${p.name} ${miss.length > 1 ? 'mancano' : 'manca'} ${what}.` };
    }
  }
  return { ok: true, hint: '' };
}

export function toPayload(d: Drafts) {
  return PROJECTS.filter((p) => d[p.type].on).map((p) => {
    const v = d[p.type];
    return {
      type: p.type,
      title: p.type === 'ALTRO' ? v.nome.trim().slice(0, 60) : p.name,
      targetLabel: v.quando.trim().slice(0, 60),
      firstStep: v.passo.trim().slice(0, 200),
    };
  });
}

export function chosenNames(d: Drafts): string[] {
  return PROJECTS.filter((p) => d[p.type].on).map(
    (p) => (p.type === 'ALTRO' && d.ALTRO.nome.trim()) || p.name,
  );
}
