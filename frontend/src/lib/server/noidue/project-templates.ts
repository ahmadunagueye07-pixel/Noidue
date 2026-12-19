// Tappe di riferimento dei progetti di vita (maquette Noi, cahier §10).
// Testi da far rileggere a un madrelingua.
import type { ProjectType } from './types';

export const STEP_TEMPLATES: Record<ProjectType, readonly string[]> = {
  MATRIMONIO: [
    'Luogo',
    'Budget',
    'Fotografo',
    'Inviti',
    'Menù',
    'Musica',
    'Abiti',
    'Fiori',
    'Anelli e viaggio di nozze',
  ],
  VIAGGIO: ['Date', 'Voli', 'Alloggio', 'Itinerario', 'Valigie'],
  CASA: ['Budget', 'Zona', 'Mutuo', 'Visite', 'Offerta', 'Trasloco'],
  BEBE: ['Parlarne con calma', 'Visita dal medico', 'La stanza', 'Congedi', 'Il nome'],
  STUDI: [],
  NUOVA_VITA: [],
  ALTRO: [],
};

/** « Siete più vicini … » — celebration line and push body. */
export const VICINI: Record<ProjectType, string> = {
  MATRIMONIO: 'al vostro matrimonio',
  VIAGGIO: 'al vostro viaggio',
  CASA: 'a casa vostra',
  BEBE: 'al vostro bebè',
  STUDI: 'al vostro traguardo',
  NUOVA_VITA: 'alla vostra nuova vita',
  ALTRO: 'al vostro progetto',
};

/** Steps a new project starts with: the couple's own first step, then the template. */
export function initialSteps(type: ProjectType, firstStep?: string | null): string[] {
  const own = firstStep?.trim();
  return [...(own ? [own] : []), ...STEP_TEMPLATES[type]];
}
