// Les mots des alertes, en français et en italien, pour les pages comme pour
// les notifications : ce qui se passe, où, et par où commencer à chercher.
import type { AlertDetail, AlertKind, Service, Severity } from './alerts';

export type Lang = 'fr' | 'it';
type Words = Record<Lang, string>;

interface Alert {
  kind: AlertKind;
  detail: AlertDetail;
}

const SERVICES: Record<Service, Words> = {
  LOGIN: { fr: 'Connexion Apple et Google', it: 'Accesso Apple e Google' },
  SERVER: { fr: 'Serveur et base de données', it: 'Server e database' },
  MEDIA: { fr: 'Stockage des médias', it: 'Archivio media' },
  PUSH: { fr: 'Notifications', it: 'Notifiche' },
  APP: { fr: "L'app elle-même", it: "L'app stessa" },
};
export const serviceName = (service: Service, lang: Lang): string => SERVICES[service][lang];

const SEVERITIES: Record<Severity, Words> = {
  CRIT: { fr: 'Critique', it: 'Critico' },
  WARN: { fr: 'Attention', it: 'Attenzione' },
  INFO: { fr: 'Info', it: 'Info' },
};
export const severityName = (severity: Severity, lang: Lang): string => SEVERITIES[severity][lang];

const SYSTEM = { android: 'Android', ios: 'iPhone' };
const PROVIDER = { google: 'Google', apple: 'Apple' };

function title({ kind, detail }: Alert): Words {
  switch (kind) {
    case 'database':
      return { fr: 'La base de données ne répond plus', it: 'Il database non risponde più' };
    case 'unavailable':
      return {
        fr: "Une fonction de l'app est indisponible",
        it: "Una funzione dell'app non è disponibile",
      };
    case 'media':
      return detail.code === 'STORAGE_NOT_CONFIGURED'
        ? {
            fr: "Le stockage des photos n'est pas branché",
            it: "L'archivio delle foto non è collegato",
          }
        : {
            fr: 'Le stockage des photos et vidéos ne répond pas',
            it: "L'archivio di foto e video non risponde",
          };
    case 'provider': {
      const name = PROVIDER[detail.provider ?? 'google'];
      return {
        fr: `Connexion avec ${name} indisponible`,
        it: `Accesso con ${name} non disponibile`,
      };
    }
    case 'clock':
      return detail.job === 'push'
        ? {
            fr: "L'envoi des notifications ne tourne plus",
            it: "L'invio delle notifiche non parte più",
          }
        : { fr: 'La tâche du soir ne tourne plus', it: "L'attività della sera non parte più" };
    case 'error':
      return { fr: "Une action de l'app a échoué", it: "Un'azione dell'app non è riuscita" };
    case 'push':
      return {
        fr: 'Le service de notifications refuse des envois',
        it: 'Il servizio di notifiche rifiuta degli invii',
      };
    case 'lost':
      return {
        fr: "Des notifications n'ont pas pu partir",
        it: 'Alcune notifiche non sono partite',
      };
    case 'crash': {
      const on = detail.platform ? SYSTEM[detail.platform] : null;
      return {
        fr: on ? `L'app s'est arrêtée d'un coup sur ${on}` : "L'app s'est arrêtée d'un coup",
        it: on ? `L'app si è fermata di colpo su ${on}` : "L'app si è fermata di colpo",
      };
    }
    case 'late':
      return {
        fr: 'Notification du soir arrivée en retard',
        it: 'Notifica della sera arrivata in ritardo',
      };
  }
}
export const alertTitle = (alert: Alert, lang: Lang): string => title(alert)[lang];

const TASKS: Words = {
  fr: 'Piste : dans Vercel, vérifier que les tâches programmées sont actives et que CRON_SECRET est bien renseigné.',
  it: 'Pista: in Vercel, verificare che le attività programmate siano attive e che CRON_SECRET sia impostato.',
};

function hint({ kind, detail }: Alert): Words {
  switch (kind) {
    case 'database':
      return {
        fr: "Piste : vérifier l'état de Neon et le quota du projet. Ce que les couples écrivent pendant la panne reste sur leur téléphone et repart ensuite.",
        it: 'Pista: verificare lo stato di Neon e la quota del progetto. Quello che le coppie scrivono nel frattempo resta sul telefono e riparte dopo.',
      };
    case 'unavailable':
      return {
        fr: 'Piste : un service dont dépend cette fonction ne répond pas. La route indique laquelle.',
        it: 'Pista: un servizio da cui dipende questa funzione non risponde. La route indica quale.',
      };
    case 'media':
      return detail.code === 'STORAGE_NOT_CONFIGURED'
        ? {
            fr: 'Piste : les réglages NOIDUE_STORAGE manquent sur ce serveur. Tout le reste de Noidue fonctionne.',
            it: 'Pista: su questo server mancano le impostazioni NOIDUE_STORAGE. Tutto il resto di Noidue funziona.',
          }
        : {
            fr: "Piste : vérifier l'état du stockage chez Neon. Les photos déjà enregistrées ne sont pas perdues.",
            it: "Pista: verificare lo stato dell'archivio su Neon. Le foto già salvate non sono perse.",
          };
    case 'provider': {
      const name = PROVIDER[detail.provider ?? 'google'];
      return {
        fr: `Incident du côté de ${name} : ses clés ne répondent pas. Les personnes déjà connectées ne voient rien.`,
        it: `Problema dalla parte di ${name}: le sue chiavi non rispondono. Chi ha già fatto l'accesso non nota nulla.`,
      };
    }
    case 'clock':
      return detail.job === 'push'
        ? {
            fr: `Les notifications en attente ne partent plus. ${TASKS.fr}`,
            it: `Le notifiche in attesa non partono più. ${TASKS.it}`,
          }
        : {
            fr: `Sans elle, la question du soir arrive dans l'app mais personne n'est prévenu. ${TASKS.fr}`,
            it: `Senza, la domanda della sera arriva nell'app ma nessuno viene avvisato. ${TASKS.it}`,
          };
    case 'error':
      return {
        fr: "Piste : un défaut du serveur, à corriger dans le code. La route et le nom de l'erreur permettent de le retrouver dans les journaux de Vercel.",
        it: "Pista: un difetto del server, da correggere nel codice. La route e il nome dell'errore permettono di ritrovarlo nei log di Vercel.",
      };
    case 'push':
      return detail.code === 'InvalidCredentials'
        ? {
            fr: 'Piste : la clé Firebase (Android) ou Apple (iPhone) manque ou a expiré dans Expo.',
            it: 'Pista: in Expo manca o è scaduta la chiave Firebase (Android) o Apple (iPhone).',
          }
        : {
            fr: "Piste : vérifier l'état du service d'Expo. Chaque notification est essayée cinq fois avant d'être abandonnée.",
            it: 'Pista: verificare lo stato del servizio di Expo. Ogni notifica viene tentata cinque volte prima di rinunciare.',
          };
    case 'lost':
      return {
        fr: "Elles ont été essayées cinq fois, puis abandonnées. La question reste ouverte dans l'app. Regarder l'alerte du service de notifications.",
        it: "Sono state tentate cinque volte, poi abbandonate. La domanda resta aperta nell'app. Guardare l'avviso del servizio di notifiche.",
      };
    case 'crash':
      return {
        fr: "Piste : la version et le nom de l'erreur disent où chercher. Rien de ce que les couples écrivent n'est joint.",
        it: "Pista: la versione e il nome dell'errore dicono dove cercare. Nulla di ciò che le coppie scrivono viene allegato.",
      };
    case 'late':
      return {
        fr: "Piste : la tâche du soir est passée après l'heure prévue. Vérifier dans Vercel l'heure de ses derniers passages.",
        it: "Pista: l'attività della sera è partita dopo l'ora prevista. Verificare in Vercel l'ora delle ultime esecuzioni.",
      };
  }
}
export const alertHint = (alert: Alert, lang: Lang): string => hint(alert)[lang];

/** « POST /api/couple/answers · TypeError »: where, in a few technical words. */
export function alertWhere({ kind, detail }: Alert, lang: Lang): string {
  if (kind === 'late' && detail.minutes !== undefined)
    return lang === 'fr'
      ? `jusqu'à ${detail.minutes} min de retard`
      : `fino a ${detail.minutes} min di ritardo`;
  return [detail.route, detail.app && `v${detail.app}`, detail.code, detail.error]
    .filter(Boolean)
    .join(' · ');
}
