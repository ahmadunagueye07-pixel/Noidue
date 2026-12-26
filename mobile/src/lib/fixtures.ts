// Données d'exemple partagées par les tests (maquette 03 Oggi).
import type { JourneyDTO } from '../api/types';

export const STEPS = [
  ["Com'è andata, davvero?", 'Raccontatevi la giornata, senza dare consigli.'],
  ['Ti ascolto', 'Ripetete con parole vostre quello che avete appena ascoltato.'],
  ['Mi è piaciuto quando…', 'Ditevi un momento della settimana che vi ha fatto bene.'],
  ['Il non detto', 'Una cosa piccola che finora è rimasta in silenzio.'],
  ['Senza schermi', "Dieci minuti a cena, con i telefoni in un'altra stanza."],
  ['A voce', 'Stasera un vocale, al posto di un messaggio.'],
  ['Il vostro riepilogo', 'Quello che vi portate da questa settimana.'],
].map(([t, d]) => ({ t: t!, d: d! }));

export function journey(p: Partial<JourneyDTO> = {}): JourneyDTO {
  return {
    theme: 'COMUNICAZIONE',
    title: 'Comunicazione',
    startDay: '2026-12-10',
    dayIndex: 2,
    doneDays: [0, 1],
    steps: STEPS,
    phrase: null,
    next: { title: 'Casa nostra', startDay: '2026-12-17', fromProject: true },
    ...p,
  };
}
