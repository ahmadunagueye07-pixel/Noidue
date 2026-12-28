// Messages d'erreur montrés à l'utilisateur — toujours en italien, toujours
// doux, jamais techniques. Clé = ApiError.code.
import { ApiError } from '../api/client';

export const DEFAULT_MESSAGE = 'Qualcosa non è andato. Riprova tra un attimo.';

export const MESSAGES: Record<string, string> = {
  OFFLINE: 'Connessione assente o debole. Non abbiamo perso nulla: riprova tra un attimo.',
  SESSION_EXPIRED: 'Per sicurezza, accedi di nuovo.',
  ACCOUNT_GONE: 'Questo account non esiste più.',
  SERVER: DEFAULT_MESSAGE,
  INVITE_NOT_FOUND:
    "Questo codice non ci risulta. Controllalo con chi te l'ha mandato, oppure chiedi un nuovo invito.",
  INVITE_EXPIRED: "L'invito è scaduto: chiedi al tuo partner di crearne uno nuovo.",
  COUPLE_FULL: 'Questo spazio è già al completo.',
  ALREADY_IN_COUPLE: 'Fai già parte di uno spazio di coppia.',
  OWN_INVITE: 'Questo è il tuo invito: va condiviso con il tuo partner.',
  NO_COUPLE: 'Non fai ancora parte di uno spazio di coppia.',
  COUPLE_CLOSED: 'Il vostro spazio di coppia è chiuso.',
  NOT_FOUND: "Non c'è più: forse è appena stato eliminato.",
  TOO_MANY_DATES: "Avete già 20 date. Toglietene una per aggiungerne un'altra.",
  COUPLE_INCOMPLETE: 'Il vostro spazio aspetta ancora il tuo partner.',
  COUPLE_COMPLETE: 'Il vostro spazio è già completo.',
  NOT_YET: 'La domanda di stasera non è ancora arrivata.',
  PREMIUM_REQUIRED: 'Questo gioco fa parte di Premium.',
  // « Hai un codice? »
  CODE_UNKNOWN: 'Questo codice non esiste. Controlla le lettere e riprova.',
  CODE_USED: 'Questo codice è già stato usato.',
  CODE_OFF: 'Questo codice non è più attivo.',
  CODE_EXPIRED: 'Questo codice è scaduto.',
  OUT_OF_ORDER: 'Prima servono le due parti: riprova tra un attimo.',
  ALREADY_SEALED: 'La tua risposta è già al sicuro.',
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
  PROVIDER_UNAVAILABLE: 'Il servizio di accesso non risponde in questo momento. Riprova tra poco.',
  GOOGLE_FAILED: 'Accesso con Google non riuscito. Riprova tra un attimo.',
  PLAY_SERVICES: 'Per accedere con Google servono i Google Play Services aggiornati.',
  // Shown on the sign-in page after the lock signed this phone out.
  LOCK_SIGNED_OUT: 'Troppi codici non corretti: per sicurezza, accedi di nuovo.',
  PIN_RESET: 'Accedi di nuovo: poi potrai scegliere un nuovo codice.',
  // I vostri ricordi, foto del giorno.
  STORAGE_NOT_CONFIGURED: 'I ricordi non sono ancora disponibili.',
  STORAGE_UNAVAILABLE: 'Non riusciamo a salvare i ricordi in questo momento. Riprova tra poco.',
  MEDIA_QUOTA: 'Lo spazio dei vostri ricordi è pieno: eliminate qualche video per fare posto.',
  MEDIA_RATE: 'Tanti ricordi in poco tempo: riprova tra qualche minuto.',
  UPLOAD_NOT_FOUND: 'Questo invio non è andato a buon fine. Riprova da capo.',
  UPLOAD_EXPIRED: "L'invio ci ha messo troppo. Riprova, magari con una connessione migliore.",
  UPLOAD_INCOMPLETE: 'Il file non è arrivato del tutto. Riprova.',
  UPLOAD_FAILED: "L'invio non è riuscito. Non abbiamo perso nulla: riprova.",
  MEDIA_INVALID: "Questo file non si può aggiungere. Prova con un'altra foto o un altro video.",
  MEDIA_UNREADABLE: 'Non riusciamo ad aprire questo file. Prova con un altro.',
  DAILY_EXISTS: 'Hai già condiviso la foto di oggi.',
  VIDEO_TOO_LONG: 'Un video può durare al massimo un minuto.',
  VIDEO_TOO_BIG: 'Questo video è troppo pesante (massimo 100 MB).',
  VIDEO_FORMAT: 'Questo formato video non è supportato. Prova con un altro video.',
  CAMERA_PERMISSION:
    'Per scattare una foto, consenti a Noidue di usare la fotocamera nelle Impostazioni del telefono.',
  APP_ONLY: 'Per aggiungere foto e video, usa Noidue sul telefono.',
  CANCELLED: 'Invio annullato.',
  SHARE_FAILED: 'Non riusciamo a preparare la condivisione. Riprova tra un attimo.',
  // Il tuo giardino segreto.
  GARDEN_NOT_CONFIGURED: 'Il giardino non è ancora disponibile.',
  GARDEN_FULL: 'Il giardino è pieno: elimina qualche nota per scriverne di nuove.',
};

export function messageFor(code: string): string {
  return MESSAGES[code] ?? DEFAULT_MESSAGE;
}

/** How a banner starts: no network at all, or one too weak to answer in time. */
export function connectionLead(err: unknown): string {
  return err instanceof ApiError && err.timedOut ? 'Connessione debole' : 'Connessione assente';
}
