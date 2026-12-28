// Données d'exemple partagées par les tests (maquette 03 Oggi).
import type { JourneyDTO, Mood, TodayDTO } from '../api/types';
import { addDays } from './dates';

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

type Who = 'both' | 'mine' | 'partner' | '';

/**
 * An evening of the week of `day`. `moods`: « SERENO/FELICE », mine then my
 * partner's, Monday first; `answers`: who answered.
 */
export function evening({
  day,
  moods = [],
  answers = [],
  ...p
}: { day: string; moods?: string[]; answers?: Who[] } & Partial<TodayDTO>): TodayDTO {
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  const days = Array.from({ length: 7 }, (_, i) => addDays(day, i - dow));
  const pair = (i: number) => {
    const [mine, partner] = (moods[i] ?? '').split('/');
    return { mine: (mine || null) as Mood | null, partner: (partner || null) as Mood | null };
  };
  const by = (i: number, who: Who) => answers[i] === 'both' || answers[i] === who;
  return {
    day,
    phase: 'EVENING',
    ritualTime: '20:30',
    question: { numero: 4, tema: 'Ricordi', testo: 'Qual è il nostro ricordo più buffo?' },
    mine: null,
    partner: { firstName: 'Marco', hasAnswered: by(dow, 'partner') },
    mood: {
      ...pair(dow),
      sky: null,
      partnerLow: false,
      week: days.map((d, i) => ({
        day: d,
        label: (['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM'] as const)[i]!,
        ...pair(i),
        sky: null,
        isToday: i === dow,
      })),
    },
    tiPenso: null,
    flame: {
      days: 3,
      streak: 3,
      todayDone: false,
      atRisk: true,
      mePresent: false,
      partnerPresent: false,
    },
    couple: { daysTogether: 25, evenings: 3 },
    week: days.map((d, i) => ({
      day: d,
      both: answers[i] === 'both',
      mine: by(i, 'mine'),
      partner: by(i, 'partner'),
    })),
    lastHeart: null,
    journey: journey(),
    sentence: null,
    ...p,
  };
}
