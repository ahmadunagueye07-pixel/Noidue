// « Una domanda dolce » : de petites questions à poser de vive voix ou par
// message, quand on a envie d'un geste. Elles ne se répondent pas dans l'app.
import { daysBetween } from './dates';

export const SWEET_QUESTIONS: readonly string[] = [
  "Cosa ti farebbe stare bene stasera, anche solo un po'?",
  'Se potessi fermare un momento di oggi, quale sceglieresti?',
  'Di cosa hai voglia stasera: parlare, ridere o stare in silenzio insieme?',
  'Se stasera cucinassi io, cosa vorresti trovare nel piatto?',
  'Quale canzone metteresti adesso, per noi due?',
  'Cosa posso togliere dalla tua lista di domani?',
  'In quale posto vorresti essere con me, in questo momento?',
  'Qual è stato il momento più leggero della tua giornata?',
  "Ti va un abbraccio lungo, di quelli senza guardare l'orologio?",
  'Quale ricordo di noi due ti tieni per le giornate storte?',
  'Se domani fosse domenica, come la passeremmo?',
  'Cosa ti è mancato di me, oggi?',
  "C'è qualcosa che vorresti raccontarmi, con calma, davanti a una tisana?",
  'Per cosa ti meriti un applauso, oggi?',
  'Quale mio piccolo gesto ti mette di buon umore?',
  'Stasera un film, due passi o subito a letto?',
  'Cosa ti ha fatto sorridere oggi, senza che nessuno se ne accorgesse?',
  'Se ti scrivessi un biglietto, dove vorresti trovarlo?',
  'Quale profumo ti fa pensare a noi due?',
  'Cosa vorresti sentirti dire, prima di dormire?',
  'Con quale parola racconteresti la tua giornata? E quella di domani?',
  'Ci prendiamo dieci minuti solo nostri, adesso?',
  'Cosa ti piacerebbe ricevere da me, questa settimana, che non si compra?',
  'Dove ti porto, la prossima volta che abbiamo un pomeriggio libero?',
];

/** Another first question every day; `more`: how many times « Un'altra » was touched. */
export function sweetQuestion(day: string, more: number): string {
  const i = daysBetween('2026-01-01', day) + more;
  const n = SWEET_QUESTIONS.length;
  return SWEET_QUESTIONS[((i % n) + n) % n]!;
}
