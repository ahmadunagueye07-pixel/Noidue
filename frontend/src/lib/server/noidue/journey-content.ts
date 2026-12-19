// Il vostro percorso : un thème par semaine, une étape par soir (cahier §7,
// fonction 4). Textes italiens : brouillon, à faire relire par un natif.
// Pur : aucun accès à la base, testé dans journey-content.test.ts.
import type { ProjectType } from './types';

export const JOURNEY_DAYS = 7;

export type JourneyTheme =
  | 'COMUNICAZIONE'
  | 'GRATITUDINE'
  | 'TEMPO_PER_NOI'
  | 'CASA'
  | 'MATRIMONIO'
  | 'VIAGGIO'
  | 'BEBE'
  | 'FUTURO';

export interface JourneyStep {
  t: string;
  d: string;
}

const RIEPILOGO: JourneyStep = {
  t: 'Il vostro riepilogo',
  d: 'Quello che vi portate da questa settimana.',
};

const STEPS: Record<JourneyTheme, { title: string; steps: JourneyStep[] }> = {
  COMUNICAZIONE: {
    title: 'Comunicazione',
    steps: [
      { t: "Com'è andata, davvero?", d: 'Raccontatevi la giornata, senza dare consigli.' },
      { t: 'Ti ascolto', d: "Ripetete con parole vostre quello che ha detto l'altro." },
      { t: 'Mi è piaciuto quando…', d: 'Ditevi un momento della settimana che vi ha fatto bene.' },
      { t: 'Il non detto', d: 'Una cosa piccola che non vi siete ancora detti.' },
      { t: 'Senza schermi', d: "Dieci minuti a cena, con i telefoni in un'altra stanza." },
      { t: 'A voce', d: 'Stasera un vocale, al posto di un messaggio.' },
    ],
  },
  GRATITUDINE: {
    title: 'Gratitudine',
    steps: [
      { t: 'Un grazie piccolo', d: 'Ringraziatevi per una cosa minuscola di oggi.' },
      { t: 'Quello che non vedo', d: "Un gesto dell'altro che di solito passa inosservato." },
      { t: 'Un biglietto', d: "Lasciate un biglietto dove l'altro lo troverà domani." },
      { t: 'Chi ci ha aiutati', d: 'Pensate insieme a una persona che vi ha aiutati come coppia.' },
      { t: 'Il complimento giusto', d: 'Un complimento preciso, non generico.' },
      { t: 'Un anno fa', d: 'Una cosa di cui siete grati, rispetto a un anno fa.' },
    ],
  },
  TEMPO_PER_NOI: {
    title: 'Tempo per noi',
    steps: [
      { t: 'Dieci minuti nostri', d: 'Dieci minuti seduti vicini, senza fare altro.' },
      { t: 'La passeggiata', d: 'Una passeggiata breve, anche solo intorno a casa.' },
      { t: 'Cucinare insieme', d: 'Preparate qualcosa insieme, anche di semplice.' },
      { t: 'La nostra canzone', d: 'Ascoltate insieme una canzone che conta per voi.' },
      { t: 'Senza schermi', d: "Un'ora di sera con i telefoni in un'altra stanza." },
      { t: 'Il prossimo appuntamento', d: 'Fissate in calendario una serata solo per voi.' },
    ],
  },
  CASA: {
    title: 'Casa nostra',
    steps: [
      { t: 'La casa dei sogni', d: 'Descrivetevi la vostra casa ideale in tre parole.' },
      { t: 'Il nostro angolo', d: "Scegliete l'angolo di casa che sentite più vostro." },
      { t: 'Un budget sereno', d: 'Parlate con calma di quanto volete spendere.' },
      { t: 'Le abitudini', d: 'Una piccola abitudine di casa che vorreste cambiare.' },
      { t: 'Fare spazio', d: 'Liberate insieme un cassetto o uno scaffale.' },
      { t: 'Il primo ospite', d: 'Chi inviterete per primo a casa vostra?' },
    ],
  },
  MATRIMONIO: {
    title: 'Verso il sì',
    steps: [
      { t: 'Perché sì', d: 'Ditevi perché avete voglia di sposarvi.' },
      { t: 'Il giorno immaginato', d: 'Descrivete quel giorno in tre immagini.' },
      { t: 'Le persone', d: 'Chi deve esserci, senza discussioni?' },
      { t: 'Le nostre tradizioni', d: 'Una tradizione di famiglia da portare con voi.' },
      { t: 'Il conto', d: 'Parlate con calma di quanto volete spendere.' },
      { t: 'Dopo la festa', d: 'Come immaginate il primo anno da sposati?' },
    ],
  },
  VIAGGIO: {
    title: 'In viaggio',
    steps: [
      { t: 'Il posto del cuore', d: 'Il viaggio più bello che avete fatto insieme.' },
      { t: 'Tre mete', d: 'Scegliete tre destinazioni: ognuno ne propone una.' },
      { t: 'Che viaggiatori siamo', d: 'Avventura o riposo? Ditevelo sinceramente.' },
      { t: 'Il salvadanaio', d: 'Decidete quanto mettere da parte ogni mese.' },
      { t: 'Una sera altrove', d: 'Cucinate un piatto del paese che sognate.' },
      { t: 'La data', d: 'Scegliete un periodo, anche approssimativo.' },
    ],
  },
  BEBE: {
    title: 'Diventare tre',
    steps: [
      { t: 'Come ci immaginiamo', d: 'Raccontatevi come vi vedete da genitori.' },
      {
        t: 'Quello che portiamo',
        d: 'Una cosa dei vostri genitori da tenere, una da lasciare.',
      },
      { t: 'Le paure', d: 'Ditevi una paura, senza cercare di risolverla.' },
      { t: 'I tempi', d: 'Parlate con calma di quando vi sentireste pronti.' },
      { t: 'Chi ci aiuterà', d: 'Le persone su cui potrete contare, vicino a voi.' },
      { t: 'Noi due, sempre', d: 'Come proteggerete il vostro tempo di coppia?' },
    ],
  },
  FUTURO: {
    title: 'Il nostro domani',
    steps: [
      { t: 'Tra cinque anni', d: 'Dove vi vedete tra cinque anni, in una frase.' },
      { t: 'Un sogno a testa', d: 'Ognuno racconta un sogno che non ha ancora detto.' },
      { t: 'Il primo passo', d: 'Il passo più piccolo verso quel sogno.' },
      { t: 'Le rinunce', d: 'Cosa siete pronti a lasciare per arrivarci?' },
      { t: 'Il sostegno', d: "Come può aiutarti l'altro, concretamente?" },
      { t: 'Una data', d: 'Scegliete una data per fare il punto insieme.' },
    ],
  },
};

/** The first journey of every couple, as in the mockups. */
export const FIRST_THEME: JourneyTheme = 'COMUNICAZIONE';

/** Themes for every couple, in this order. */
const GENERIC: readonly JourneyTheme[] = ['COMUNICAZIONE', 'GRATITUDINE', 'TEMPO_PER_NOI'];

/** « Lo abbiamo scelto pensando ai vostri progetti » : the theme of each project. */
const PROJECT_THEME: Record<ProjectType, JourneyTheme> = {
  MATRIMONIO: 'MATRIMONIO',
  VIAGGIO: 'VIAGGIO',
  CASA: 'CASA',
  BEBE: 'BEBE',
  STUDI: 'FUTURO',
  NUOVA_VITA: 'FUTURO',
  ALTRO: 'FUTURO',
};

export function isJourneyTheme(v: string): v is JourneyTheme {
  return Object.prototype.hasOwnProperty.call(STEPS, v);
}

export function journeyTitle(theme: JourneyTheme): string {
  return STEPS[theme].title;
}

/** The seven evenings: six steps of the theme, then the couple's riepilogo. */
export function journeySteps(theme: JourneyTheme): JourneyStep[] {
  return [...STEPS[theme].steps, RIEPILOGO];
}

/**
 * The theme of the next journey. The very first one is Comunicazione. Then a
 * theme of the couple's projects not done yet (projects in the order they
 * were created), then the least-done theme among the ones that fit the couple.
 */
export function nextTheme(
  done: readonly string[],
  projectTypes: readonly ProjectType[],
): { theme: JourneyTheme; fromProject: boolean } {
  if (!done.length) return { theme: FIRST_THEME, fromProject: false };
  const fromProjects: JourneyTheme[] = [];
  for (const t of projectTypes) {
    const theme = PROJECT_THEME[t];
    if (!fromProjects.includes(theme)) fromProjects.push(theme);
  }
  const count = (t: JourneyTheme) => done.filter((d) => d === t).length;
  const fresh = fromProjects.find((t) => count(t) === 0);
  if (fresh) return { theme: fresh, fromProject: true };
  const last = done[done.length - 1];
  const pool = [...GENERIC, ...fromProjects.filter((t) => !GENERIC.includes(t))].filter(
    (t) => t !== last,
  );
  let best = pool[0]!;
  for (const t of pool) if (count(t) < count(best)) best = t;
  return { theme: best, fromProject: fromProjects.includes(best) && !GENERIC.includes(best) };
}
