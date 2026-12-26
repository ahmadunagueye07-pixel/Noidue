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

/**
 * Each theme has several weeks of its own: when it comes back, a couple meets
 * six new evenings. The themes everyone shares return every few weeks, so they
 * have four; the ones that come from a project have two or three.
 */
const THEMES: Record<JourneyTheme, { title: string; weeks: readonly JourneyStep[][] }> = {
  COMUNICAZIONE: {
    title: 'Comunicazione',
    weeks: [
      [
        { t: "Com'è andata, davvero?", d: 'Raccontatevi la giornata, senza dare consigli.' },
        { t: 'Ti ascolto', d: 'Ripetete con parole vostre quello che avete appena ascoltato.' },
        {
          t: 'Mi è piaciuto quando…',
          d: 'Ditevi un momento della settimana che vi ha fatto bene.',
        },
        { t: 'Il non detto', d: 'Una cosa piccola che finora è rimasta in silenzio.' },
        { t: 'Senza schermi', d: "Dieci minuti a cena, con i telefoni in un'altra stanza." },
        { t: 'A voce', d: 'Stasera un vocale, al posto di un messaggio.' },
      ],
      [
        { t: 'Tre minuti a testa', d: 'Parla una persona sola, poi tocca a chi ha ascoltato.' },
        { t: 'La domanda in più', d: 'A ogni racconto, fate una domanda in più del solito.' },
        { t: 'Il nostro segnale', d: 'Scegliete una parola per dire «ho bisogno di una pausa».' },
        { t: 'Quello che mi pesa', d: 'Una cosa piccola che pesa, senza cercare colpevoli.' },
        { t: 'Due passi', d: 'Parlate camminando: spesso viene più facile.' },
        { t: 'Grazie di avermelo detto', d: 'Chiudete la serata con questa frase.' },
      ],
      [
        { t: 'Il termometro', d: "Da uno a dieci, com'è andata la giornata? E perché?" },
        {
          t: 'Nei tuoi panni',
          d: 'Raccontate la giornata di chi avete accanto, come la immaginate.',
        },
        { t: 'La frase giusta', d: 'Quale frase vi calma, quando la giornata è storta?' },
        { t: 'Una buona notizia', d: 'Una a testa, anche minuscola, con tutti i dettagli.' },
        { t: 'A metà giornata', d: 'Domani scrivetevi a mezzogiorno, senza un motivo.' },
        { t: 'Occhi negli occhi', d: "Un minuto in silenzio. Poi raccontatevi com'è stato." },
      ],
      [
        {
          t: 'Due vere, una falsa',
          d: 'Tre cose sulla giornata: chi ascolta indovina quella falsa.',
        },
        { t: 'Che cosa ti aiuta', d: 'Consigli, silenzio o un abbraccio? Ditevelo prima.' },
        { t: 'Con il senno di poi', d: 'Una discussione di tempo fa: oggi che cosa direste?' },
        { t: 'Parole nostre', d: "Fate l'elenco delle parole che capite solo voi due." },
        { t: 'Il mio tono', d: 'Dite la stessa frase in tre modi: quale arriva meglio?' },
        { t: 'Prima di dormire', d: "L'ultima frase della sera, stasera sceglietela con cura." },
      ],
    ],
  },
  GRATITUDINE: {
    title: 'Gratitudine',
    weeks: [
      [
        { t: 'Un grazie piccolo', d: 'Ringraziatevi per una cosa minuscola di oggi.' },
        { t: 'Quello che non vedo', d: 'Un gesto di ogni giorno che di solito passa inosservato.' },
        { t: 'Un biglietto', d: 'Nascondete un biglietto, da trovare domani.' },
        { t: 'Una mano tesa', d: 'Pensate insieme a una persona che ha aiutato la vostra coppia.' },
        { t: 'Il complimento giusto', d: 'Un complimento preciso, non generico.' },
        { t: 'Un anno fa', d: "Una cosa bella di oggi, che un anno fa non c'era." },
      ],
      [
        { t: 'Tre cose belle', d: 'Tre cose belle di oggi, in ordine di arrivo.' },
        { t: 'Il merito è tuo', d: 'Una cosa riuscita bene, grazie a chi avete accanto.' },
        { t: 'Il lavoro invisibile', d: 'Chi ha pensato a cosa, questa settimana? Ditevi grazie.' },
        { t: 'Una telefonata', d: 'Chiamate, o scrivete, a una persona che vi vuole bene.' },
        { t: 'La foto del mese', d: "Cercate la foto più bella dell'ultimo mese e raccontatela." },
        { t: 'Grazie, casa', d: "L'angolo, o l'oggetto, che oggi vi ha fatto stare bene." },
      ],
      [
        { t: 'Un brindisi', d: 'Guardatevi negli occhi e brindate a una piccola vittoria.' },
        { t: 'Mano nella mano', d: 'Prendetevi per mano e dite grazie per un gesto di oggi.' },
        { t: 'Il difetto che amo', d: 'Un difetto che, in fondo, vi fa sorridere.' },
        { t: 'Da dove veniamo', d: 'Una cosa buona che avete ricevuto dalla vostra famiglia.' },
        {
          t: 'Una dolce sorpresa',
          d: 'Un caffè a letto, un cioccolatino in tasca: a voi la scelta.',
        },
        { t: 'La lista corta', d: 'Cinque cose della vostra vita insieme che non cambiereste.' },
      ],
      [
        { t: 'Il momento migliore', d: 'Qual è stato, oggi? Raccontatelo come in un film.' },
        { t: 'Grazie per ieri', d: 'A volte un grazie arriva il giorno dopo, e vale doppio.' },
        { t: 'Una dedica', d: 'Dedicate una canzone, e dite perché.' },
        { t: 'Ho imparato da te', d: 'Una cosa che prima non sapevate, o non sapevate fare.' },
        {
          t: 'Il piatto preferito',
          d: 'Preparate, o ordinate, quello che fa felice chi avete accanto.',
        },
        { t: 'Una riga a testa', d: 'Scrivete una riga su questa settimana, e tenetela.' },
      ],
    ],
  },
  TEMPO_PER_NOI: {
    title: 'Tempo per noi',
    weeks: [
      [
        {
          t: 'Dieci minuti nostri',
          d: 'Dieci minuti sul divano, fianco a fianco, senza fare altro.',
        },
        { t: 'La passeggiata', d: 'Una passeggiata breve, anche solo intorno a casa.' },
        { t: 'Cucinare insieme', d: 'Preparate qualcosa insieme, anche di semplice.' },
        { t: 'La nostra canzone', d: 'Ascoltate insieme una canzone che conta per voi.' },
        { t: 'Senza schermi', d: "Un'ora di sera con i telefoni in un'altra stanza." },
        { t: 'Il prossimo appuntamento', d: 'Fissate in calendario una serata solo per voi.' },
      ],
      [
        { t: 'Aperitivo in casa', d: 'Due bicchieri, qualche oliva, la luce bassa.' },
        { t: 'Una partita', d: 'A briscola, o a un gioco da tavolo: chi perde fa il caffè.' },
        { t: 'La colazione lenta', d: 'Domani mattina, dieci minuti in più a tavola.' },
        { t: 'Il film del cuore', d: 'Rivedete una scena che sapete a memoria.' },
        { t: 'Un massaggio', d: 'Cinque minuti a testa: spalle, mani o piedi.' },
        { t: 'Da turista in città', d: 'Scegliete un posto della città che non avete mai visto.' },
      ],
      [
        { t: 'Ballare in cucina', d: "Una canzone sola, mentre l'acqua bolle." },
        { t: 'Il libro a due voci', d: 'Leggete una pagina a testa, a voce alta.' },
        { t: 'Niente programmi', d: "Una sera libera: decidete all'ultimo minuto." },
        { t: 'Il dolce della domenica', d: 'Compratelo, o preparatelo, e dividetelo a metà.' },
        { t: 'Le vecchie foto', d: 'Dieci minuti nel passato: trovate la più buffa.' },
        { t: 'Fuori a cena', d: 'Una persona sceglie il posto, una la scusa per festeggiare.' },
      ],
      [
        { t: 'Guardare il cielo', d: 'Cinque minuti alla finestra, o sul balcone.' },
        { t: 'La prima volta', d: 'Una cosa mai fatta insieme, anche minuscola.' },
        { t: 'La playlist', d: 'Tre canzoni a testa, per la vostra prossima gita.' },
        { t: 'A quattro mani', d: 'Montate, piantate, riparate: una cosa sola, insieme.' },
        { t: 'Luci basse', d: 'Una cena a lume di candela, anche con la pizza.' },
        { t: 'Il rito del sabato', d: 'Inventate una piccola abitudine che sia solo vostra.' },
      ],
    ],
  },
  CASA: {
    title: 'Casa nostra',
    weeks: [
      [
        { t: 'La casa dei sogni', d: 'Descrivetevi la vostra casa ideale in tre parole.' },
        { t: 'Il nostro angolo', d: "Scegliete l'angolo di casa che sentite più vostro." },
        { t: 'Un budget sereno', d: 'Parlate con calma di quanto volete spendere.' },
        { t: 'Le abitudini', d: 'Una piccola abitudine di casa che vorreste cambiare.' },
        { t: 'Fare spazio', d: 'Liberate insieme un cassetto o uno scaffale.' },
        { t: 'La prima cena', d: 'Chi sarà la prima persona a cena da voi?' },
      ],
      [
        { t: 'Il quartiere', d: 'Mercato, parco o silenzio: che cosa vi serve vicino a casa?' },
        { t: 'Chi fa che cosa', d: 'Un compito di casa da dividere meglio, da questa settimana.' },
        { t: 'La luce giusta', d: 'Cambiate posto a una lampada e guardate la differenza.' },
        { t: "L'oggetto di famiglia", d: 'Un oggetto delle vostre famiglie da portare con voi.' },
        { t: 'La lista vera', d: 'Tre cose indispensabili, tre che possono aspettare.' },
        { t: "Un quarto d'ora", d: 'Musica alta, e quindici minuti per sistemare insieme.' },
      ],
    ],
  },
  MATRIMONIO: {
    title: 'Verso il sì',
    weeks: [
      [
        { t: 'Perché sì', d: 'Ditevi perché avete voglia di sposarvi.' },
        { t: 'Il giorno immaginato', d: 'Descrivete quel giorno in tre immagini.' },
        { t: 'Le persone', d: 'Chi deve esserci, senza discussioni?' },
        { t: 'Le nostre tradizioni', d: 'Una tradizione di famiglia da portare con voi.' },
        { t: 'Il conto', d: 'Parlate con calma di quanto volete spendere.' },
        { t: 'Dopo la festa', d: 'Come immaginate il primo anno dopo il sì?' },
      ],
      [
        { t: 'La promessa piccola', d: 'Una promessa di ogni giorno, accanto a quelle solenni.' },
        { t: 'Il menu', d: 'Un piatto che non può mancare, uno di cui fare a meno.' },
        { t: 'Il primo ballo', d: 'Scegliete tre canzoni possibili e provatene una, stasera.' },
        { t: 'Le famiglie', d: 'Come farle sentire a casa, quel giorno?' },
        { t: 'Una cosa in meno', d: 'Togliete dalla lista una cosa che non vi somiglia.' },
        { t: 'Il nostro modo', d: 'Che cosa renderà quel giorno solo vostro?' },
      ],
    ],
  },
  VIAGGIO: {
    title: 'In viaggio',
    weeks: [
      [
        { t: 'Il posto del cuore', d: 'Il viaggio più bello che avete fatto insieme.' },
        { t: 'Tre mete', d: 'Una meta a testa, e una terza da scegliere insieme.' },
        { t: 'Il nostro passo', d: 'Avventura o riposo? Ditevelo con sincerità.' },
        { t: 'Il salvadanaio', d: 'Decidete quanto mettere da parte ogni mese.' },
        { t: 'Una sera altrove', d: 'Cucinate un piatto del paese che sognate.' },
        { t: 'La data', d: 'Scegliete un periodo, anche approssimativo.' },
      ],
      [
        { t: 'La valigia', d: 'Tre cose che non possono mancare, una da lasciare a casa.' },
        { t: 'Dieci parole', d: 'Imparate insieme dieci parole della lingua del posto.' },
        { t: 'La giornata perfetta', d: "Dall'alba alla cena: raccontatela ora per ora." },
        { t: 'Il piano B', d: "E se piove? Trovate un'alternativa che vi piace." },
        { t: 'Una piccola follia', d: 'Una sola spesa pazza: quale sarà?' },
        { t: 'La cartolina', d: 'Scrivete oggi la cartolina che spedirete da lì.' },
      ],
    ],
  },
  BEBE: {
    title: 'Diventare tre',
    weeks: [
      [
        { t: 'Come ci immaginiamo', d: 'Raccontatevi come vi vedete nel ruolo di genitori.' },
        {
          t: 'Quello che portiamo',
          d: 'Una cosa dei vostri genitori da tenere, una da lasciare.',
        },
        { t: 'Le paure', d: 'Ditevi una paura, senza cercare di risolverla.' },
        { t: 'I tempi', d: 'Parlate con calma di quale vi sembra il momento giusto.' },
        { t: 'Chi ci aiuterà', d: 'Le persone su cui potrete contare, vicino a voi.' },
        { t: 'Noi due, sempre', d: 'Come proteggerete il vostro tempo di coppia?' },
      ],
      [
        { t: 'I nomi', d: 'Due nomi a testa, e quelli da non proporre mai.' },
        { t: 'La favola della sera', d: "La storia, o la canzone, che ricordate dall'infanzia." },
        { t: 'Le notti', d: 'Come vi dareste il cambio, nelle notti difficili?' },
        { t: 'La regola di casa', d: 'La più importante, per voi due.' },
        { t: 'Quello che resta', d: 'Che cosa non vorreste perdere delle vostre serate?' },
        { t: 'Due righe', d: 'Scrivete due righe a chi, un giorno, potrebbe leggerle.' },
      ],
    ],
  },
  FUTURO: {
    title: 'Il nostro domani',
    weeks: [
      [
        { t: 'Tra cinque anni', d: 'Dove vi vedete tra cinque anni, in una frase.' },
        { t: 'Un sogno a testa', d: 'Raccontate un sogno mai detto a voce alta.' },
        { t: 'Il primo passo', d: 'Il passo più piccolo verso quel sogno.' },
        { t: 'Le rinunce', d: 'Che cosa potreste lasciare, per arrivarci?' },
        { t: 'Il sostegno', d: 'Di quale aiuto concreto avete bisogno? Chiedetelo.' },
        { t: 'Una data', d: 'Scegliete una data per fare il punto insieme.' },
      ],
      [
        { t: 'La lista dei dieci', d: 'Dieci cose da fare insieme, prima o poi.' },
        { t: 'Le nostre giornate', d: 'Che cosa vorreste cambiare, a cominciare dal lavoro?' },
        { t: 'Il freno', d: 'Che cosa vi frena? Ditelo, senza cercare soluzioni.' },
        { t: 'Chi ci ispira', d: 'Una coppia che ammirate, e perché.' },
        { t: 'Il piano semplice', d: 'Un obiettivo, tre passi, nessuna fretta.' },
        { t: 'Un brindisi a domani', d: 'Festeggiate in anticipo una cosa che arriverà.' },
      ],
      [
        { t: 'Il titolo', d: 'Se il prossimo anno fosse un film, come si chiamerebbe?' },
        { t: 'Il coraggio', d: 'Una cosa che fareste, se fosse impossibile sbagliare.' },
        { t: 'Il tempo', d: "Se aveste un'ora in più al giorno, a cosa la dareste?" },
        { t: 'Il salvadanaio', d: 'Una piccola somma al mese, per una cosa bella.' },
        { t: 'Una parola', d: 'Scegliete la parola che vi guiderà nei prossimi mesi.' },
        { t: 'La lettera', d: 'Due righe a voi due, da rileggere tra un anno.' },
      ],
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
  return Object.prototype.hasOwnProperty.call(THEMES, v);
}

export function journeyTitle(theme: JourneyTheme): string {
  return THEMES[theme].title;
}

/**
 * The seven evenings: six steps of the theme, then the couple's riepilogo.
 * `before` = how many times the couple has already had this theme.
 */
export function journeySteps(theme: JourneyTheme, before = 0): JourneyStep[] {
  const { weeks } = THEMES[theme];
  return [...weeks[before % weeks.length]!, RIEPILOGO];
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
