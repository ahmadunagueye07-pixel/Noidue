// Passo 3 · I vostri progetti di vita : brouillons, validation, envoi ;
// et la liste « Ci sto / Ne parliamo » du partenaire invité (maquette Marco).
import type { LifeProjectDTO, ProjectType } from '../api/types';
import { longItalianDate } from './dates';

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
      // The server keeps step titles to 120 characters.
      firstStep: v.passo.trim().slice(0, 120),
    };
  });
}

/** The project each type of this form landed on: the only ones it may delete. */
export type FormIds = Partial<Record<ProjectType, string>>;

/**
 * After a save: per type sent, the project this form owns — one the server
 * says it just created, or one this form created on an earlier save. A
 * project of the same type the partner created first is never claimed.
 */
export function formIds(
  before: FormIds,
  projects: Pick<LifeProjectDTO, 'id' | 'type'>[],
  sent: ProjectType[],
  created: readonly string[],
): FormIds {
  const ids: FormIds = {};
  for (const type of sent) {
    const p = projects.find(
      (x) => x.type === type && (created.includes(x.id) || before[type] === x.id),
    );
    if (p) ids[type] = p.id;
  }
  return ids;
}

/** Projects this form saved earlier and the person has now switched off. */
export function removedIds(d: Drafts, mine: FormIds): string[] {
  return PROJECTS.flatMap((p) => {
    const id = mine[p.type];
    return id && !d[p.type].on ? [id] : [];
  });
}

/** « Giugno 2027 » under a project: as written, or its exact date. */
export function projectWhen(p: Pick<LifeProjectDTO, 'targetLabel' | 'targetDate'>): string | null {
  const label = p.targetLabel?.trim();
  if (label) return label.charAt(0).toUpperCase() + label.slice(1);
  return p.targetDate ? longItalianDate(p.targetDate) : null;
}

function joinNames(names: string[]): string {
  return names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

/**
 * Under Marco's list. A doubt becomes the next evening question (tonight's
 * may already be set), never a no.
 */
export function talkLine(titles: string[]): string {
  const names = titles.map((t) => t.split(' — ')[0]!.trim());
  if (!names.length)
    return 'Quello che non ti convince diventa una domanda per la sera, non un no.';
  if (names.length === 1)
    return `La prossima domanda della sera sarà su ${names[0]}, per parlarne con calma.`;
  return `Le prossime domande della sera saranno su ${joinNames(names)}, una alla volta.`;
}

const TUTTI: Record<number, string> = { 2: 'Tutti e due', 3: 'Tutti e tre' };

/** « Il vostro inizio · Progetti » for the invited partner. */
export function projectsLine(total: number, talk: number): string {
  if (total <= 0) return 'Più avanti, in Noi';
  if (talk <= 0)
    return total === 1 ? 'Uno, insieme' : `${TUTTI[total] ?? `Tutti e ${total}`}, insieme`;
  const together = total - talk;
  return together > 0 ? `${together} insieme · ${talk} da parlarne` : `${talk} da parlarne`;
}
