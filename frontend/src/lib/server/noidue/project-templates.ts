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
  VIAGGIO: ['Le date', 'Voli', 'Alloggio', 'Itinerario', 'Valigie'],
  CASA: ['Budget', 'Zona', 'Mutuo', 'Visite', 'Offerta', 'Trasloco'],
  BEBE: ['Parlarne con calma', 'Visita dal medico', 'La stanza', 'Congedi', 'Il nome'],
  STUDI: [],
  NUOVA_VITA: [],
  ALTRO: [],
};

/** « Un passo in più verso … » — celebration line and push body. */
export const VERSO: Record<ProjectType, string> = {
  MATRIMONIO: 'il vostro matrimonio',
  VIAGGIO: 'il vostro viaggio',
  CASA: 'casa vostra',
  BEBE: 'il vostro bebè',
  STUDI: 'il vostro traguardo',
  NUOVA_VITA: 'la vostra nuova vita',
  ALTRO: 'il vostro progetto',
};

/** Steps a new project starts with: the couple's own first step, then the template. */
export function initialSteps(type: ProjectType, firstStep?: string | null): string[] {
  const own = firstStep?.trim();
  return [...(own ? [own] : []), ...STEP_TEMPLATES[type]];
}
