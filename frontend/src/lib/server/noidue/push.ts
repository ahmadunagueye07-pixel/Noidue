// Notifications push de Noidue — file d'attente en base (PushJob).
// Les textes sont fixés ici : jamais le contenu d'une réponse ou d'un
// message, seulement le prénom de l'expéditeur.
import 'server-only';
import type { Prisma } from '@prisma/client';

export type PushKind =
  | 'ritual'
  | 'partner_answered'
  | 'answers_open'
  | 'reminder'
  | 'flame_risk'
  | 'partner_mood'
  | 'ti_penso'
  | 'project_step'
  | 'ritual_time'
  | 'morning_mood'
  | 'partner_joined'
  | 'partner_left'
  | 'space_closed'
  | 'journey_step'
  | 'partner_reacted'
  | 'partner_photo'
  | 'photo_saved'
  | 'anniversary_tomorrow'
  | 'birthday_tomorrow'
  | 'date_tomorrow'
  | 'valentine_tomorrow'
  | 'game_turn'
  | 'game_ready';

/** Italian copy, to be proofread by a native speaker. `{nome}` = sender's first name. */
export const PUSH_COPY: Record<PushKind, { title: string; body: string }> = {
  ritual: { title: 'La domanda di stasera è qui', body: 'Rispondete insieme, a occhi chiusi.' },
  partner_answered: {
    title: '{nome} ha risposto',
    body: 'La sua risposta è sigillata. Tocca a te.',
  },
  // To the one who answered first, once the other one has too.
  answers_open: {
    title: 'Le vostre risposte sono pronte',
    body: '{nome} ha risposto: ora potete leggerle insieme.',
  },
  reminder: {
    title: '{nome} ti aspetta',
    body: 'La sua risposta è sigillata. La domanda di stasera è ancora aperta.',
  },
  flame_risk: {
    title: 'La fiamma vi aspetta',
    body: 'La domanda di stasera è ancora aperta. Bastano due minuti.',
  },
  partner_mood: {
    title: '{nome} ha aggiornato il meteo di noi',
    body: 'Guarda il vostro cielo di stasera.',
  },
  ti_penso: { title: '{nome} ti pensa', body: '♥' },
  project_step: { title: '{nome} ha completato una tappa', body: 'Siete più vicini {vicini}.' },
  ritual_time: { title: '{nome} ha spostato la domanda della sera', body: '{quando} alle {ora}.' },
  morning_mood: {
    title: 'Che tempo fa, stamattina?',
    body: 'Scegli il tuo meteo: {nome} lo vedrà nel vostro cielo.',
  },
  partner_joined: {
    title: '{nome} è con te su Noidue',
    body: 'Il vostro spazio è aperto, per tutti e due.',
  },
  partner_left: {
    title: '{nome} ha lasciato lo spazio di coppia',
    body: 'Le vostre risposte restano al sicuro per 30 giorni.',
  },
  space_closed: {
    title: 'Il vostro spazio su Noidue si è chiuso',
    body: '{nome} ha eliminato il suo account.',
  },
  journey_step: { title: '{nome} ha segnato la tappa di stasera', body: 'Fatta, per tutti e due.' },
  partner_reacted: {
    title: '{nome} ha reagito alla tua risposta',
    body: 'Guarda la sua reazione.',
  },
  partner_photo: {
    title: '{nome} ha condiviso la foto del giorno',
    body: 'Aggiungi la tua: finirà nei vostri ricordi.',
  },
  photo_saved: {
    title: '{nome} ha aggiunto la sua foto del giorno',
    body: 'Ora è nei vostri ricordi.',
  },
  // « Le vostre date », the day before. `{anni}` = « 1 anno », « 3 anni ».
  anniversary_tomorrow: {
    title: 'Domani è il vostro anniversario',
    body: '{anni} insieme. Basta un piccolo gesto.',
  },
  birthday_tomorrow: {
    title: 'Domani è il compleanno di {nome}',
    body: 'Hai ancora oggi per pensare a un piccolo gesto.',
  },
  // Never the title of the date: it could be read on a locked screen.
  date_tomorrow: {
    title: 'Domani è un giorno speciale per voi',
    body: "L'avete segnato tra le vostre date, in Noi.",
  },
  valentine_tomorrow: {
    title: 'Domani è San Valentino',
    body: 'Un piccolo gesto vale più di un grande regalo.',
  },
  // `{gioco}` = « Scegli tu. » and a space, or nothing for a Torrido: it could
  // be read on a locked screen.
  game_turn: {
    title: '{nome} ti aspetta per giocare',
    body: '{gioco}La sua parte è sigillata: ora tocca a te.',
  },
  game_ready: {
    title: '{nome} ha giocato: ora si scopre',
    body: '{gioco}Le vostre due parti sono pronte: apritele insieme.',
  },
};

/** Screen the app opens when the notification is tapped. */
const TARGET: Record<PushKind, 'domanda' | 'oggi' | 'noi' | 'giochi'> = {
  ritual: 'domanda',
  partner_answered: 'domanda',
  answers_open: 'domanda',
  reminder: 'domanda',
  flame_risk: 'domanda',
  partner_mood: 'oggi',
  ti_penso: 'oggi',
  project_step: 'noi',
  ritual_time: 'oggi',
  morning_mood: 'oggi',
  partner_joined: 'oggi',
  partner_left: 'oggi',
  space_closed: 'oggi',
  journey_step: 'oggi',
  partner_reacted: 'domanda',
  partner_photo: 'noi',
  photo_saved: 'noi',
  anniversary_tomorrow: 'noi',
  birthday_tomorrow: 'noi',
  date_tomorrow: 'noi',
  valentine_tomorrow: 'noi',
  game_turn: 'giochi',
  game_ready: 'giochi',
};

export interface EnqueuePushInput {
  userId: string;
  kind: PushKind;
  dedupeKey: string;
  /** First name of the person the notification is about. */
  nome?: string | null;
  /** Other `{placeholders}` of the copy (never an answer, a message or a step title). */
  vars?: Record<string, string>;
  /**
   * Not before this instant: the caller's own clock (`now`), so a job
   * queued under an injected clock is due under that same clock.
   */
  scheduledAt: Date;
}

type PushTx = Pick<Prisma.TransactionClient, 'pushJob'>;

/**
 * Queue a push. Safe inside an interactive transaction: duplicates are
 * skipped with ON CONFLICT DO NOTHING (a P2002 would abort the Postgres tx).
 * Returns 1 when queued, 0 when the dedupe key was already used.
 */
export async function enqueuePush(tx: PushTx, input: EnqueuePushInput): Promise<number> {
  const copy = PUSH_COPY[input.kind];
  const nome = input.nome?.trim() || 'Il tuo partner';
  const fill = (t: string): string =>
    Object.entries({ nome, ...input.vars }).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, v), t);
  const r = await tx.pushJob.createMany({
    data: [
      {
        userId: input.userId,
        kind: input.kind,
        dedupeKey: input.dedupeKey,
        title: fill(copy.title),
        body: fill(copy.body),
        data: { kind: input.kind, screen: TARGET[input.kind] },
        scheduledAt: input.scheduledAt,
      },
    ],
    skipDuplicates: true,
  });
  return r.count;
}
