// Giochi (maquette 06) : les 10 jeux rangés par envie et la sfida della
// settimana ; leurs questions sont dans games-decks.ts. Textes italiens :
// brouillon, à faire relire par un natif. Les Torridi restent suggestifs,
// jamais explicites (classement 17+ chez Apple). Pur : aucun accès à la base.
import { addDays, daysBetween } from './day';
import type { SfidaUnit } from './types';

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
    'Dieci domande: cinque su di te, cinque su chi ami. Rispondete ognuno per conto suo, poi scoprite insieme quante ne avete indovinate.',
  ),
  G(
    'disegna',
    'Disegna il tuo partner',
    'pencil',
    'sage',
    10,
    ['Divertenti'],
    'Due minuti, un dito, nessun talento richiesto. Poi vi scambiate i ritratti e li commentate.',
  ),
  G(
    'verita',
    'Due verità e una bugia',
    'mask',
    'rose',
    5,
    ['Divertenti'],
    'Scrivete tre cose su di voi: due vere e una inventata. Poi ognuno va a caccia della bugia.',
  ),
  G(
    'casa',
    'Casa dei sogni',
    'house',
    'sage',
    10,
    ['Profondi', 'Dolci'],
    'Stanza per stanza, immaginate la vostra casa. Ognuno sceglie in segreto, poi scoprite dove vi incontrate.',
  ),
  G(
    'complimento',
    'Il complimento',
    'hand-heart',
    'rose',
    3,
    ['Dolci'],
    'Scrivete un complimento mai detto ad alta voce. Niente battute, solo verità. Poi li aprite insieme.',
  ),
  G(
    'ricordi',
    'Ricordi a sorpresa',
    'images',
    'sage',
    10,
    ['Dolci', 'Profondi'],
    'Un telefono solo, cinque carte per tornare ai vostri momenti. Raccontateveli a turno, senza fretta.',
  ),
  G(
    'scegli',
    'Scegli tu',
    'shuffle',
    'rose',
    5,
    ['Divertenti'],
    "Due opzioni, una scelta veloce, dieci volte. Poi scoprite dove andate d'accordo, e vi raccontate il perché del resto.",
  ),
  G(
    'parole',
    'Parole dolci',
    'feather',
    'sage',
    5,
    ['Dolci'],
    'Tre parole a testa, senza mostrarle. Poi le leggete insieme.',
  ),
  G(
    'sfida',
    'Sfida serale',
    'timer',
    'rose',
    15,
    ['Torridi'],
    'Un telefono solo, cinque piccole sfide a turno: uno sguardo che dura un minuto, un ballo lento, un bacio dove decide chi lo riceve. Si può sempre passare alla prossima.',
    true,
  ),
  G(
    'desideri',
    'Desideri',
    'flame',
    'sage',
    10,
    ['Torridi'],
    'Scrivete in segreto tre desideri. Poi li aprite insieme, e ognuno ne sceglie uno da realizzare.',
    true,
  ),
];

export function getGame(id: string): Game | undefined {
  return GAMES.find((g) => g.id === id);
}

// ── Sfida della settimana ──────────────────────────────────────────────────

/** Three times to tick together, from Monday to Sunday. */
export const SFIDA_TARGET = 3;

interface Sfida {
  title: string;
  text: string;
  /** What is counted: « anche stasera », « anche stamattina », « anche oggi ». */
  unit: SfidaUnit;
}
const S = (unit: SfidaUnit, title: string, text: string): Sfida => ({ title, text, unit });

/** Six months without seeing the same one twice. Only ever add to the end. */
export const SFIDE: readonly Sfida[] = [
  S('SERA', 'Tre cene senza telefono', "I telefoni in un'altra stanza, dall'antipasto al caffè."),
  S('GIORNO', 'Tre passeggiate insieme', 'Anche solo dieci minuti, mano nella mano.'),
  S('SERA', 'Tre ricette in due', "C'è chi taglia e chi mescola. Poi si fa cambio."),
  S('SERA', 'Tre buonanotte vere', 'Spegnete la luce nello stesso momento, senza schermi.'),
  S('GIORNO', 'Tre complimenti a sorpresa', 'Uno al giorno, nel momento più inatteso.'),
  S('SERA', 'Tre sere di musica', 'Una canzone a testa, ascoltata insieme fino alla fine.'),
  S('GIORNO', 'Tre piccoli aiuti', 'Una cosa che di solito non tocca a voi, fatta senza dirlo.'),
  S('GIORNO', 'Tre abbracci lunghi', 'Venti secondi, senza dire niente.'),
  S('GIORNO', 'Tre biglietti scritti a mano', 'Anche due parole, in una tasca o accanto al caffè.'),
  S('SERA', 'Tre domande mai fatte', 'Una a testa, prima di dormire. Si ascolta e basta.'),
  S('GIORNO', 'Tre caffè in due', 'Allo stesso tavolo, finché le tazze sono vuote.'),
  S('SERA', 'Tre sere senza serie', 'Divano sì, schermo no: scegliete voi come riempirle.'),
  S('GIORNO', 'Tre grazie ad alta voce', 'Per una cosa che di solito date per scontata.'),
  S(
    'GIORNO',
    'Tre foto di giorni qualunque',
    "Con la foto del giorno, in Noi. Niente pose: la vita com'è.",
  ),
  S('SERA', 'Tre dolci divisi a metà', "Un cucchiaino a testa, e l'ultimo boccone si offre."),
  S('SERA', 'Tre balli in cucina', 'Una canzone intera, mentre la cena aspetta.'),
  S('SERA', 'Tre giornate raccontate', 'Il momento più bello e il più faticoso, a turno.'),
  S('MATTINA', 'Tre baci prima di uscire', 'Senza le chiavi in mano, e senza fretta.'),
  S('GIORNO', 'Tre telefonate a sorpresa', 'Al posto di un messaggio: basta un minuto.'),
  S('GIORNO', 'Tre angoli messi a posto', 'Un cassetto, uno scaffale, una borsa. Insieme.'),
  S(
    'SERA',
    'Tre pagine ad alta voce',
    'Un libro, una poesia, una ricetta: una voce legge, si ascolta in due.',
  ),
  S('GIORNO', 'Tre risate cercate', 'Un video, una storia, una vecchia foto. Vale tutto.'),
  S('SERA', 'Tre tavole apparecchiate bene', 'Tovaglia, bicchieri belli, anche per una pasta.'),
  S(
    'GIORNO',
    'Tre tramonti insieme',
    'Dalla finestra va benissimo. Se piove, si guarda la pioggia.',
  ),
  S('MATTINA', 'Tre colazioni insieme', 'A tavola, senza fretta, prima di uscire di casa.'),
  S('SERA', 'Tre brindisi', "Anche con l'acqua. A una cosa bella di oggi."),
];

/** Monday of the week of `day` (YYYY-MM-DD). */
export function weekStart(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}

/** The same challenge for every couple in a given week, in turn. */
export function sfidaOf(week: string): Sfida {
  const n = Math.floor(daysBetween('2026-01-05', week) / 7); // a Monday
  return SFIDE[((n % SFIDE.length) + SFIDE.length) % SFIDE.length]!;
}
