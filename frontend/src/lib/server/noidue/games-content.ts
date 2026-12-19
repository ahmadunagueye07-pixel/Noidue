// Giochi (maquette 06) : les 10 jeux rangés par envie, la sfida della
// settimana, les pièces de « Casa dei sogni ». Textes italiens : brouillon, à
// faire relire par un natif. Les Torridi restent suggestifs, jamais explicites
// (classement 17+ chez Apple). Pur : aucun accès à la base.
import { addDays, daysBetween } from './day';

export const MOODS_FILTER = ['Dolci', 'Divertenti', 'Profondi', 'Torridi'] as const;
export type GameMood = (typeof MOODS_FILTER)[number];

export interface Game {
  id: string;
  name: string;
  icon: string;
  tint: 'rose' | 'sage';
  min: number;
  tags: GameMood[];
  rule: string;
  premium: boolean;
}

const G = (
  id: string,
  name: string,
  icon: string,
  tint: 'rose' | 'sage',
  min: number,
  tags: GameMood[],
  rule: string,
  premium = false,
): Game => ({ id, name, icon, tint, min, tags, rule, premium });

export const GAMES: readonly Game[] = [
  G(
    'quanto',
    'Quanto mi conosci',
    'question',
    'rose',
    5,
    ['Divertenti', 'Profondi'],
    "A turno rispondete a dieci domande sull'altro. Chi indovina di più sceglie il prossimo gioco.",
  ),
  G(
    'disegna',
    'Disegna il tuo partner',
    'pencil',
    'sage',
    10,
    ['Divertenti'],
    'Due minuti, un foglio, nessun talento richiesto. Poi vi scambiate i ritratti e li commentate.',
  ),
  G(
    'verita',
    'Due verità e una bugia',
    'mask',
    'rose',
    5,
    ['Divertenti'],
    "Dite tre cose su di voi: due vere e una inventata. L'altro deve scovare la bugia.",
  ),
  G(
    'casa',
    'Casa dei sogni',
    'house',
    'sage',
    10,
    ['Profondi', 'Dolci'],
    'Stanza per stanza, immaginate insieme la vostra casa. Ognuno sceglie in segreto, poi scoprite dove vi incontrate.',
  ),
  G(
    'complimento',
    'Il complimento',
    'hand-heart',
    'rose',
    3,
    ['Dolci'],
    "Ognuno fa all'altro un complimento mai detto ad alta voce. Niente battute, solo verità.",
  ),
  G(
    'ricordi',
    'Ricordi a sorpresa',
    'images',
    'sage',
    10,
    ['Dolci', 'Profondi'],
    "L'app pesca una vostra domanda passata. Rileggete le risposte e raccontate a turno cosa vi è rimasto di quel giorno.",
  ),
  G(
    'scegli',
    'Scegli tu',
    'shuffle',
    'rose',
    5,
    ['Divertenti'],
    'Due opzioni, una scelta veloce, poi si spiega il perché. Dieci round, senza pensarci troppo.',
  ),
  G(
    'parole',
    'Parole dolci',
    'feather',
    'sage',
    5,
    ['Dolci'],
    "Scrivete tre parole che descrivono l'altro, senza mostrarle. Poi le leggete insieme.",
  ),
  G(
    'sfida',
    'Sfida serale',
    'timer',
    'rose',
    15,
    ['Torridi'],
    'Cinque piccole sfide a turno: uno sguardo che dura un minuto, un ballo lento in cucina, un bacio dove decide l’altro. Chi si tira indietro sceglie la sfida successiva.',
    true,
  ),
  G(
    'desideri',
    'Desideri',
    'flame',
    'sage',
    10,
    ['Torridi'],
    'Scrivete in segreto tre desideri per una serata solo vostra. Poi leggeteli a turno e scegliete insieme quale realizzare, e quando.',
    true,
  ),
];

export function getGame(id: string): Game | undefined {
  return GAMES.find((g) => g.id === id);
}

// ── Sfida della settimana ──────────────────────────────────────────────────

/** Three evenings to tick together, from Monday to Sunday. */
export const SFIDA_TARGET = 3;

const SFIDE: readonly { title: string; text: string }[] = [
  {
    title: 'Tre cene senza telefono',
    text: "I telefoni in un'altra stanza, dall'antipasto al caffè.",
  },
  {
    title: 'Tre passeggiate insieme',
    text: 'Anche solo dieci minuti, dopo cena, mano nella mano.',
  },
  { title: 'Tre colazioni insieme', text: 'Seduti, senza fretta, prima di uscire di casa.' },
  { title: 'Tre buonanotte vere', text: 'Spegnete la luce nello stesso momento, senza schermi.' },
  { title: 'Tre complimenti a sorpresa', text: "Uno al giorno, quando l'altro non se lo aspetta." },
  { title: 'Tre sere di musica', text: 'Una canzone a testa, ascoltata insieme fino alla fine.' },
  { title: 'Tre piccoli aiuti', text: "Fate una cosa che di solito fa l'altro, senza dirlo." },
  { title: 'Tre abbracci lunghi', text: 'Venti secondi, senza dire niente.' },
];

/** Monday of the week of `day` (YYYY-MM-DD). */
export function weekStart(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}

/** The same challenge for every couple in a given week, in turn. */
export function sfidaOf(week: string): { title: string; text: string } {
  const n = Math.floor(daysBetween('2026-01-05', week) / 7); // a Monday
  return SFIDE[((n % SFIDE.length) + SFIDE.length) % SFIDE.length]!;
}

// ── Casa dei sogni ─────────────────────────────────────────────────────────

export interface CasaRound {
  title: string;
  short: string;
  q: string;
  opts: [string, string, string];
}

export const CASA: readonly CasaRound[] = [
  {
    title: 'La cucina',
    short: 'la cucina',
    q: 'Come la immagini, la vostra cucina?',
    opts: [
      'Aperta sul soggiorno',
      'Grande, con un tavolo per gli amici',
      'Piccola, ma piena di luce',
    ],
  },
  {
    title: 'La vista',
    short: 'la vista',
    q: 'Dalla finestra, cosa vedete la mattina?',
    opts: ['Le colline', 'I tetti della città', 'Un giardino tutto vostro'],
  },
  {
    title: 'Una stanza in più',
    short: 'la stanza in più',
    q: 'Se ci fosse una stanza in più, sarebbe…',
    opts: ['Uno studio per due', 'Una camera per gli ospiti', 'La cameretta, un giorno'],
  },
];
