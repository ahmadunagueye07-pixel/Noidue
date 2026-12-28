// L'invitation vue par le partenaire invité (maquette Marco) : textes de
// chaque état, avec ou sans le prénom de qui invite (inconnu quand l'espace
// est complet : l'aperçu ne révèle rien). Italien neutre, à relire.

/** What the link shows: the invitation, or why it cannot open the space. */
export type InviteView = 'invite' | 'expired' | 'full' | 'already' | 'missing';

export interface InviteText {
  eyebrow?: string;
  title: string;
  lead: string;
  note?: string;
}

export const INVITE_OFFLINE = "Connessione assente. L'invito resta valido: riprova tra un attimo.";

function clean(name: string | null | undefined): string | null {
  const n = name?.trim();
  return n ? n : null;
}

export function inviteText(view: InviteView, inviter: string | null | undefined): InviteText {
  const n = clean(inviter);
  const who = n ?? 'chi ti ha invitato';
  switch (view) {
    case 'invite':
      return {
        eyebrow: n ? `Un invito da ${n}` : 'Un invito su Noidue',
        title: n ? `${n} ti aspetta` : 'Il vostro spazio ti aspetta',
        lead: 'Il vostro spazio su Noidue è già pronto: una domanda al giorno, solo per voi due.',
      };
    case 'expired':
      return {
        title: 'Questo invito è scaduto',
        lead: `Gli inviti restano aperti 7 giorni. Chiedi a ${who} di mandartene uno nuovo: basta un tocco.`,
      };
    case 'full':
      return {
        title: 'Questo spazio è già al completo',
        lead: `Ogni spazio di Noidue è per due persone soltanto. Controlla con ${who} che l'invito sia quello giusto.`,
      };
    case 'already':
      return {
        title: 'Sei già in uno spazio di coppia',
        lead: `Ogni account vive in un solo spazio di Noidue. Per entrare ${n ? `in quello di ${n}` : 'in un altro'}, prima esci da quello attuale: lo trovi in Impostazioni, alla voce «Spazio di coppia».`,
        note: `${n ?? 'Chi ti ha invitato'} non vede nulla del tuo spazio attuale.`,
      };
    case 'missing':
      return {
        title: 'Questo invito non esiste',
        lead: 'Il link è incompleto, oppure il codice è cambiato. Chiedi un nuovo invito, o scrivi il codice a mano.',
      };
  }
}

/** « Scrivi a Giulia » — WhatsApp, the person picks the chat. */
export function writeLabel(inviter: string | null | undefined): string {
  const n = clean(inviter);
  return n ? `Scrivi a ${n}` : 'Scrivi su WhatsApp';
}

/** The message WhatsApp opens with; the person can still change it there. */
export function writeText(view: 'expired' | 'full' | 'already'): string {
  switch (view) {
    case 'expired':
      return 'Ciao! Il tuo invito su Noidue è scaduto: me ne mandi uno nuovo?';
    case 'full':
      return 'Ciao! Il tuo invito su Noidue dice che lo spazio è già al completo: mi mandi quello giusto?';
    case 'already':
      return 'Ciao! Ho visto il tuo invito su Noidue: prima esco dal mio spazio attuale, poi entro nel tuo.';
  }
}

/** A join refused by the server → the state to show (null: a calm notice). */
export function viewForJoinError(code: string): InviteView | 'own' | null {
  switch (code) {
    case 'INVITE_EXPIRED':
      return 'expired';
    case 'COUPLE_FULL':
      return 'full';
    case 'ALREADY_IN_COUPLE':
      return 'already';
    case 'INVITE_NOT_FOUND':
      return 'missing';
    case 'OWN_INVITE':
      return 'own';
    default:
      return null;
  }
}

/**
 * Joining shares one's moods, answers and projects: it needs a yes. Signing in
 * from the invitation is that yes, and so is an invitation seen before signing
 * in (kept as `pendingInvite`). Someone already signed in who just taps a link
 * sees the invitation first and chooses.
 */
export function joinsWithoutAsking(
  signedInOnArrival: boolean,
  pendingInvite: string | null,
  code: string,
): boolean {
  return !signedInOnArrival || pendingInvite === code;
}

/**
 * Whether to ask before trying the link. An expired one is tried at once: the
 * server can only refuse it (or recognise your own space), nothing changes.
 */
export function asksFirst(consent: 'auto' | 'ask', status: 'OPEN' | 'EXPIRED' | 'FULL'): boolean {
  return consent === 'ask' && status !== 'EXPIRED';
}

/** The yes, on the invitation seen while already signed in. */
export function acceptLabel(inviter: string | null | undefined): string {
  const n = clean(inviter);
  return n ? `Entra nello spazio con ${n}` : 'Entra nello spazio';
}
