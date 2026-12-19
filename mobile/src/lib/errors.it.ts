// Messages d'erreur montrés à l'utilisateur — toujours en italien, toujours
// doux, jamais techniques. Clé = ApiError.code.
export const DEFAULT_MESSAGE = 'Qualcosa non è andato. Riprova tra un attimo.';

export const MESSAGES: Record<string, string> = {
  OFFLINE: 'Connessione assente. Non abbiamo perso nulla: riprova tra un attimo.',
  SESSION_EXPIRED: 'Per sicurezza, accedi di nuovo.',
  SERVER: DEFAULT_MESSAGE,
  INVITE_NOT_FOUND:
    'Questo codice non ci risulta. Controllatelo insieme, oppure chiedi un nuovo invito.',
  INVITE_EXPIRED: "L'invito è scaduto: chiedi al tuo partner di crearne uno nuovo.",
  COUPLE_FULL: 'Questo spazio è già al completo.',
  ALREADY_IN_COUPLE: 'Fai già parte di uno spazio di coppia.',
  OWN_INVITE: 'Questo è il tuo invito: va condiviso con il tuo partner.',
  NO_COUPLE: 'Non fai ancora parte di uno spazio di coppia.',
  COUPLE_CLOSED: 'Il vostro spazio di coppia è chiuso.',
  NOT_FOUND: "Non c'è più: forse è appena stato eliminato.",
  COUPLE_INCOMPLETE: 'Il vostro spazio aspetta ancora il tuo partner.',
  COUPLE_COMPLETE: 'Il vostro spazio è già completo.',
  NOT_YET: 'La domanda di stasera non è ancora arrivata.',
  PREMIUM_REQUIRED: 'Questo gioco fa parte di Premium.',
  OUT_OF_ORDER: 'Una stanza alla volta: scegliete prima la precedente.',
  ALREADY_SEALED: 'La tua risposta è già custodita.',
  INVALID_DAY: 'Questa domanda è passata: ce ne sarà una nuova stasera.',
  INVALID_INPUT: 'Qualcosa non torna. Controlla e riprova.',
  TEST_CODE_INVALID: 'Codice di prova non corretto. Controllalo e riprova.',
  TOO_FAST: 'Il tuo pensiero è appena arrivato. Aspetta un momento.',
  TOO_MANY_ATTEMPTS: 'Troppi tentativi. Riprova tra qualche minuto.',
  EMAIL_NOT_VERIFIED: 'Questo account non è verificato. Prova con un altro.',
  ACCOUNT_SUSPENDED: 'Questo account è sospeso.',
  INVALID_REFRESH: 'Per sicurezza, accedi di nuovo.',
  INVALID_TOKEN: 'Accesso non riuscito. Riprova tra un attimo.',
  PROVIDER_NOT_CONFIGURED: 'Questo modo di accesso non è ancora disponibile.',
  GOOGLE_FAILED: 'Accesso con Google non riuscito. Riprova tra un attimo.',
  PLAY_SERVICES: 'Per accedere con Google servono i Google Play Services aggiornati.',
  // Shown on the sign-in page after the lock signed this phone out.
  LOCK_SIGNED_OUT: 'Troppi codici non corretti: per sicurezza, accedi di nuovo.',
  PIN_RESET: 'Accedi di nuovo: poi potrai scegliere un nuovo codice.',
};

export function messageFor(code: string): string {
  return MESSAGES[code] ?? DEFAULT_MESSAGE;
}
