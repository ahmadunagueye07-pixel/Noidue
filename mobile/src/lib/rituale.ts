// Oggi, la carte du soir : où en est le rituel, et la seule chose à faire
// maintenant. Puis la flamme et la phrase des grands soirs.
// Pur : l'écran rend, les règles sont ici.
import type { TodayDTO } from '../api/types';

export type RitualStep = 'meteo' | 'domanda' | 'gioco';
/** `sealed`: my part is done, my partner's is awaited. */
export type RitualStepState = 'done' | 'now' | 'sealed' | 'next';
export type RitualAction = 'MOOD' | 'START' | 'ANSWER' | 'TI_PENSO' | 'REVEAL' | 'GAME' | 'REREAD';

export interface RitualView {
  title: string;
  /** The title is tonight's question: it is set as one. */
  question: boolean;
  /** « N° 4 · Ricordi », with the question. */
  meta: string | null;
  line: string;
  steps: { key: RitualStep; label: string; state: RitualStepState }[];
  /** Null when there is nothing to do but wait. `quiet`: possible, not needed. */
  cta: { label: string; action: RitualAction; quiet?: boolean } | null;
}

export interface RitualFacts {
  /** My answer is on this phone, waiting for the network. */
  queued: boolean;
  /** I have opened tonight's two answers. */
  opened: boolean;
  /** A game was played today. */
  played: boolean;
  /** Tomorrow's hour, when it has just been changed. */
  tomorrow?: string | undefined;
}

/** « N° 4 · Ricordi »: the same wherever a question is met again. */
export const questionMeta = (q: { numero: number; tema: string }) => `N° ${q.numero} · ${q.tema}`;

/** On the page of the question, that is where one is: the weather can wait for later. */
export function onQuestion(steps: RitualView['steps']): RitualView['steps'] {
  const at = steps.find((s) => s.key === 'domanda')!.state;
  if (at !== 'next') return steps;
  return steps.map((s): RitualView['steps'][number] =>
    s.key === 'domanda' ? { ...s, state: 'now' } : s.state === 'now' ? { ...s, state: 'next' } : s,
  );
}

export function ritualView(t: TodayDTO, partner: string, f: RitualFacts): RitualView {
  const mood = !!t.mood?.mine;
  const evening = !!t.question;
  const both = !!t.mine && t.partner.text !== undefined;
  const mine = !!t.mine || f.queued;
  const steps = (domanda: RitualStepState): RitualView['steps'] => [
    { key: 'meteo', label: 'Meteo', state: mood ? 'done' : mine ? 'next' : 'now' },
    { key: 'domanda', label: 'Domanda', state: domanda },
    {
      key: 'gioco',
      label: 'Gioco',
      state: f.played ? 'done' : domanda === 'done' ? 'now' : 'next',
    },
  ];
  const view = (v: Partial<RitualView> & Pick<RitualView, 'title' | 'line' | 'steps' | 'cta'>) => ({
    question: false,
    meta: null,
    ...v,
  });

  if (!evening) {
    const first = t.couple.daysTogether === 1 && t.couple.evenings === 0;
    return view({
      title: `Stasera alle ${t.ritualTime}, ${first ? 'la vostra prima domanda' : 'una domanda per voi due'}.`,
      line: mood
        ? `${partner} vede il tuo meteo. Alle ${t.ritualTime} vi avvisiamo noi.`
        : first
          ? 'Questo cuore si tesse in due: il tuo meteo dà il colore al tuo filo.'
          : `Intanto, racconta a ${partner} come stai.`,
      steps: steps('next'),
      cta: mood ? null : { label: 'Scegli il tuo meteo', action: 'MOOD' },
    });
  }

  if (!mine)
    return view({
      title: t.question!.testo,
      question: true,
      meta: questionMeta(t.question!),
      line: t.partner.hasAnswered
        ? `${partner} ha già risposto: il suo filo ti aspetta.`
        : 'Una risposta a testa, in segreto. Poi si aprono insieme.',
      steps: steps(mood ? 'now' : 'next'),
      cta: mood
        ? { label: 'Rispondi alla domanda', action: 'ANSWER' }
        : { label: 'Inizia il rituale', action: 'START' },
    });

  if (!both)
    return t.mine
      ? view({
          title: 'La tua risposta è sigillata.',
          line: `Si apre insieme a quella di ${partner}: ti avvisiamo noi.`,
          steps: steps('sealed'),
          cta: { label: 'Manda un «Ti penso»', action: 'TI_PENSO', quiet: true },
        })
      : view({
          title: 'La tua risposta è al sicuro.',
          line: 'È salvata sul telefono e parte da sola, appena torna la rete.',
          steps: steps('sealed'),
          cta: null,
        });

  if (!f.opened)
    return view({
      title: 'Le vostre risposte sono pronte.',
      line: 'Prendetevi un momento, poi apritele insieme.',
      steps: steps('now'),
      cta: { label: 'Scoprite le risposte', action: 'REVEAL' },
    });

  return f.played
    ? view({
        title: 'Per stasera è tutto.',
        line: tomorrowLine(f.tomorrow ?? t.ritualTime),
        steps: steps('done'),
        cta: { label: 'Rileggete le risposte', action: 'REREAD', quiet: true },
      })
    : view({
        title: 'Anche stasera, insieme.',
        line: "Per chiudere in dolcezza c'è un gioco, se vi va.",
        steps: steps('done'),
        cta: { label: 'Scegliete un gioco', action: 'GAME' },
      });
}

// ── La fin de la soirée ────────────────────────────────────────────────────

/** What makes one come back: the next question already has its hour. */
export const tomorrowLine = (hour: string) => `Domani alle ${hour} vi aspetta un'altra domanda.`;

export function flameLine(t: Pick<TodayDTO, 'flame'>): string {
  const days = t.flame?.days ?? 0;
  if (!days) return 'Si accende stasera';
  return `${count(days)} insieme`;
}

/** Beside the journey, on one line; nothing until it lights up. */
export function flameShort(t: Pick<TodayDTO, 'flame'>): string | null {
  return t.flame?.days ? count(t.flame.days) : null;
}

const count = (days: number) => `${days} ${days === 1 ? 'giorno' : 'giorni'}`;

const MILESTONES: Record<number, string> = {
  1: 'La vostra prima serata su Noidue.',
  3: "Tre serate insieme: un'abitudine comincia così.",
  7: 'Sette serate, sette cose in più che sapete di voi.',
  14: 'Quattordici serate: quante cose da ricordare.',
  30: 'Trenta serate insieme. È già un piccolo diario di voi due.',
  50: 'Cinquanta serate insieme, una risposta alla volta.',
  100: 'Cento serate insieme. Andate a rileggere la prima.',
  200: 'Duecento serate: un libro intero, scritto a quattro mani.',
  365: 'Trecentosessantacinque serate. Un anno intero di voi due.',
};

/** A few evenings deserve a sentence; the others, only their two threads. */
export function eveningMilestone(evenings: number): string | null {
  return MILESTONES[evenings] ?? null;
}
