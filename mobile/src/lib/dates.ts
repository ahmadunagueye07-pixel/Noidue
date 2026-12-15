// Dates en italien, sans dépendre de l'Intl du téléphone (Hermes est inégal).
const GIORNI = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
const MESI = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];

function parts(day: string): { y: number; m: number; d: number; dow: number } {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return { y, m, d, dow: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

/** '2026-12-12' → 'Sabato 12 dicembre'. */
export function formatItalianDate(day: string): string {
  const p = parts(day);
  return `${GIORNI[p.dow]} ${p.d} ${MESI[p.m - 1]}`;
}

/** '2026-12-12' → '12 dic'. */
export function shortItalianDate(day: string): string {
  const p = parts(day);
  return `${p.d} ${MESI[p.m - 1]!.slice(0, 3)}`;
}

/** Salut selon l'heure locale : la nuit reste « Buonasera ». */
export function greeting(localHour: number): 'Buongiorno' | 'Buon pomeriggio' | 'Buonasera' {
  if (localHour >= 18 || localHour < 5) return 'Buonasera';
  if (localHour >= 13) return 'Buon pomeriggio';
  return 'Buongiorno';
}
