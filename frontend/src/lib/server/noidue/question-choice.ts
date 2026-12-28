// Quelle question ce soir ? Pur, sans base de données : mêmes entrées, même
// question, donc jamais deux questions différentes sur les deux téléphones.
// Testé sur des années entières dans question-choice.test.ts.
import { getQuestions, type Question } from './content';
import type { JourneyTheme } from './journey-content';

/** The first evenings are the same for every couple, in this order (cahier §12). */
export const FROZEN_EVENINGS = 30;
/** The most intimate questions (livello 3) wait until the couple has warmed up. */
const LEVEL_3_FROM = 60;
/** Two questions that look alike stay at least this many evenings apart. */
export const LOOK_ALIKE_GAP = 45;

/** The way a question starts: « Quale… », « Cosa… », « C'è… », « Se… ». */
export function openingOf(testo: string): string {
  const [first = '', second = ''] = testo
    .toLowerCase()
    .replace(/[«»,:?]/g, '')
    .split(/\s+/);
  if (/^qual/.test(first)) return 'quale';
  if (/^com/.test(first)) return 'come';
  if (first === 'ti' && second === 'ricordi') return 'ricordi';
  return first;
}

const EMPTY = new Set(
  (
    'il lo la i gli le un uno una e ed o a ad al allo alla ai agli alle di del dello della dei ' +
    'degli delle da dal dalla dai in nel nella nei nelle con per su sul sulla sui tra fra che chi ' +
    'cui non mi ti ci si vi me te noi due tu io se come cosa quale qual quali quando dove è sono ' +
    'sei era fosse sarebbe sarà ho hai ha hanno abbiamo avessimo avresti fa faccio fare fatto ' +
    'facciamo facessimo potessimo potessi potremmo vorresti vorrei piacerebbe piace più meno anche ' +
    'solo ancora mai proprio davvero po primo prima dopo poi tuo tua tuoi tue mio mia miei mie ' +
    'nostro nostra nostri nostre insieme volta questo questa questi quello quella quelli qualcosa ' +
    'tutto tutti tutta giorno giorni momento sera sere secondo senza'
  ).split(' '),
);

/** The words that carry the subject of a question, cut to their root. */
function subjectOf(testo: string): string[] {
  const words = testo
    .toLowerCase()
    .replace(/[^a-zàèéìòù0-9]+/g, ' ')
    .trim()
    .split(' ');
  return [...new Set(words.filter((w) => w.length > 1 && !EMPTY.has(w)).map((w) => w.slice(0, 5)))];
}

const SUBJECTS = new Map(getQuestions().map((q) => [q.id, subjectOf(q.testo)]));
/** « casa » or « famiglia » come back in dozens of questions: they say little. */
const COMMON_FROM = 9;
const USES = new Map<string, number>();
for (const words of SUBJECTS.values()) for (const w of words) USES.set(w, (USES.get(w) ?? 0) + 1);

/** Same subject, said almost the same way (« la nostra estate… », twice in a month). */
export function lookAlike(a: Question, b: Question): boolean {
  if (a.id === b.id) return true;
  const x = SUBJECTS.get(a.id) ?? [];
  const y = SUBJECTS.get(b.id) ?? [];
  const shared = x.filter((w) => y.includes(w));
  if (!shared.some((w) => (USES.get(w) ?? 0) < COMMON_FROM)) return false;
  return shared.length >= 2 || Math.min(x.length, y.length) <= 2;
}

/** `periodo` in « MM-DD », both ends included; a period may run over New Year. */
export function inSeason(q: Question, day: string): boolean {
  if (!q.periodo) return false;
  const today = day.slice(5);
  const { da, a } = q.periodo;
  return da <= a ? today >= da && today <= a : today >= da || today <= a;
}

const isDelicate = (q: Question) => q.registro === 'Intimità' || q.registro === 'Conflitti';

/**
 * Tonight's question. Never one already asked while others are waiting; then,
 * as far as the questions left allow it: nothing of yesterday's theme or
 * wording, nothing that looks like a recent evening, a question of the season
 * when there is one, and every other evening the theme of the week's journey.
 *
 * `asked` holds the ids of every past evening, oldest first.
 */
export function chooseQuestion(
  asked: readonly string[],
  tonight: { day: string; theme: JourneyTheme | null },
): Question {
  const all = getQuestions();
  const byId = new Map(all.map((q) => [q.id, q]));
  // « Ne parliamo » evenings (project questions) are not part of the catalogue.
  const past = asked.map((id) => byId.get(id)).filter((q): q is Question => !!q);

  const times = new Map<string, number>();
  for (const q of past) times.set(q.id, (times.get(q.id) ?? 0) + 1);
  const least = Math.min(...all.map((q) => times.get(q.id) ?? 0));
  let left = all.filter((q) => (times.get(q.id) ?? 0) === least);
  if (least === 0 && past.length < FROZEN_EVENINGS) return left[0]!;

  const keep = (rule: (q: Question) => boolean) => {
    const some = left.filter(rule);
    if (some.length) left = some;
  };
  const last = past[past.length - 1];
  const recent = past.slice(-LOOK_ALIKE_GAP);
  if (least > 0) {
    // A new round: what was asked in the last months can wait a little longer.
    const lately = new Set(past.slice(-Math.floor(all.length / 2)).map((q) => q.id));
    keep((q) => !lately.has(q.id));
  }
  keep((q) => q.livello < 3 || past.length >= LEVEL_3_FROM);
  keep((q) => !q.periodo || inSeason(q, tonight.day));
  if (last) {
    keep((q) => q.tema !== last.tema);
    keep((q) => openingOf(q.testo) !== openingOf(last.testo));
    keep((q) => !(isDelicate(q) && isDelicate(last)));
  }
  keep((q) => !recent.some((r) => lookAlike(q, r)));
  if (!recent.slice(-2).some((q) => q.periodo)) keep((q) => !!q.periodo);
  const { theme } = tonight;
  if (theme && past.length % 2 === 0) keep((q) => q.percorsi.includes(theme));
  return left[0]!;
}
