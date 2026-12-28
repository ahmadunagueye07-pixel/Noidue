// Informativa sulla privacy et Termini di servizio de Noidue (pages /privacy
// et /termini, ouvertes depuis l'app). Le texte est en italien ; l'identité du
// titulaire vient de l'environnement : LEGAL_NAME, LEGAL_EMAIL, LEGAL_ADDRESS.
// Brouillon sérieux, à faire relire par un juriste avant le lancement
// (mobile/STORES.md).
import 'server-only';

export const LEGAL_UPDATED = '28 dicembre 2026';

export interface LegalIdentity {
  name: string;
  email: string;
  address: string | null;
  /** False while LEGAL_NAME or LEGAL_EMAIL is missing: the pages show placeholders. */
  complete: boolean;
}

export interface LegalSection {
  title: string;
  paragraphs: string[];
  list?: string[];
}

export function legalIdentity(
  env: Record<string, string | undefined> = process.env,
): LegalIdentity {
  const name = env.LEGAL_NAME?.trim();
  const email = env.LEGAL_EMAIL?.trim();
  return {
    name: name || '[titolare da indicare]',
    email: email || '[email da indicare]',
    address: env.LEGAL_ADDRESS?.trim() || null,
    complete: !!name && !!email,
  };
}

export function privacySections(id: LegalIdentity): LegalSection[] {
  const owner = id.address ? `${id.name}, ${id.address}` : id.name;
  return [
    {
      title: 'In breve',
      paragraphs: [
        'Noidue è lo spazio privato di una coppia: una domanda ogni sera, il meteo di noi due, i vostri progetti e i vostri ricordi. Qui spieghiamo in parole semplici quali dati trattiamo, perché, per quanto tempo e quali sono i tuoi diritti.',
        'Nessuna pubblicità, nessuna profilazione, nessun dato venduto o ceduto ad altri. Mai.',
      ],
    },
    {
      title: 'Chi tratta i tuoi dati',
      paragraphs: [
        `Il titolare del trattamento è ${owner}.`,
        `Per qualsiasi domanda sulla privacy, o per esercitare i tuoi diritti, scrivi a ${id.email}.`,
      ],
    },
    {
      title: 'Quali dati trattiamo',
      paragraphs: [],
      list: [
        "Account: il tuo nome, l'indirizzo email e l'identificativo dell'account Apple o Google con cui accedi. Noidue non usa password.",
        "Spazio di coppia: il collegamento con il tuo partner, il codice d'invito, l'ora della domanda della sera, il fuso orario, fino a che giorno avete Premium e, se li indicate, la data del vostro inizio, la vostra città e le date che segnate insieme (per esempio il primo appuntamento).",
        "Compleanno: se lo indichi, il giorno e il mese del tuo compleanno, mai l'anno. Lo vede chi è con te nello spazio di coppia, che il giorno prima riceve un promemoria.",
        'Contenuti: le risposte alle domande della sera, la tua metà della frase della settimana, il meteo che scegli ogni giorno, i gesti come «Ti penso», quello che scrivi, scegli o disegni nei giochi, e i progetti di vita, con le loro tappe, date e somme messe da parte.',
        "Foto e video: la tua foto del profilo, se ne scegli una (la vede solo chi è con te nello spazio di coppia), la foto del giorno e i ricordi che aggiungete, con il titolo, il luogo, la data e le due parole che scrivete. Prima dell'invio il telefono ridisegna ogni foto senza i suoi metadati e cancella dal video la posizione GPS: la posizione non arriva mai sul server. L'app apre la fotocamera o la galleria solo quando scegli tu cosa aggiungere.",
        "Giardino segreto: le note che scrivi solo per te. Sono cifrate nel database, il tuo partner non le vede mai e nell'app si aprono solo con Face ID, l'impronta o il codice di Noidue.",
        "Ciclo: le date del ciclo restano solo sul tuo telefono. Se scegli di condividerle, il server conserva soltanto la data dell'ultimo inizio e la durata media, per mostrare al tuo partner il prossimo inizio; le cancella appena smetti di condividerle.",
        'Impostazioni e notifiche: le tue preferenze (avvisi, meteo del mattino, blocco), il codice che permette di inviare notifiche al tuo telefono e le notifiche in attesa di invio.',
        "Dati tecnici: l'indirizzo IP e i dati tecnici delle richieste, compresa la versione di Noidue e del sistema del telefono, usati per la sicurezza (per esempio contro i tentativi ripetuti) e per correggere gli errori. Per sapere quante coppie ha toccato un problema usiamo un'impronta cifrata, che si cancella quando il problema è risolto.",
        "Salute dell'app: quante volte Noidue si apre e se si è fermata di colpo, con la versione dell'app e del sistema, e il nome tecnico della pagina e dell'errore. Il telefono invia questi numeri senza il tuo account, senza il modello del telefono e senza niente di quello che scrivi.",
      ],
    },
    {
      title: 'Perché li trattiamo',
      paragraphs: [],
      list: [
        'Per farti usare Noidue: creare lo spazio di coppia, mostrare a te e al tuo partner ciò che vi scambiate, inviare la domanda della sera. Base giuridica: il contratto che accetti iscrivendoti (art. 6, par. 1, lett. b del GDPR).',
        'Per proteggere il servizio e prevenire gli abusi. Base giuridica: il nostro legittimo interesse (art. 6, par. 1, lett. f).',
        "Per sapere se Noidue funziona e quanto viene usata: contiamo le persone, le coppie attive ogni giorno, le serate completate e le volte in cui l'app si ferma. Sono solo numeri, senza nomi e senza contenuti. Base giuridica: il nostro legittimo interesse (art. 6, par. 1, lett. f).",
        'Per le notifiche: arrivano solo se le autorizzi sul telefono, e puoi disattivarle in ogni momento in Impostazioni.',
        'Per la condivisione del ciclo, che riguarda la salute: solo con il tuo consenso esplicito (art. 9, par. 2, lett. a), che dai con il pulsante «Condividi» e puoi revocare in ogni momento.',
      ],
    },
    {
      title: 'Cosa non facciamo mai',
      paragraphs: [
        "Nell'app, le vostre risposte le vedete soltanto voi due: la risposta del partner si apre solo dopo che hai dato la tua. Lo stesso vale per i giochi. E «La frase a metà» si legge solo quando ci sono entrambe le metà.",
        "Le foto e i video, foto del profilo compresa, non sono mai pubblici: l'app li mostra solo a voi due, con link privati che scadono dopo un'ora.",
        'Non leggiamo i vostri contenuti, se non quando serve a risolvere un problema tecnico che ci segnali o quando lo impone la legge. Non li usiamo per statistiche, né per pubblicità.',
        'Lo spazio da cui seguiamo Noidue mostra solo numeri: da lì non si può leggere una risposta, né vedere una foto.',
      ],
    },
    {
      title: 'Con chi li condividiamo',
      paragraphs: [
        'Usiamo pochi fornitori tecnici, che trattano i dati solo per nostro conto, secondo le nostre istruzioni e con un contratto che li obbliga alla riservatezza:',
      ],
      list: [
        "servizi cloud per il server, il database e l'archivio privato delle foto e dei video;",
        'Expo, Apple e Google, per recapitare le notifiche sul tuo telefono;',
        "Apple e Google, per l'accesso con il tuo account;",
        'un servizio di monitoraggio degli errori, quando è attivo.',
      ],
    },
    {
      title: "Trasferimenti fuori dall'Unione europea",
      paragraphs: [
        "Alcuni fornitori hanno sede negli Stati Uniti, e oggi il database e l'archivio delle foto e dei video si trovano negli Stati Uniti. In questi casi il trasferimento avviene con le garanzie previste dal GDPR: la decisione di adeguatezza per i fornitori aderenti al Data Privacy Framework UE-USA, oppure le clausole contrattuali standard della Commissione europea.",
      ],
    },
    {
      title: 'Per quanto tempo li conserviamo',
      paragraphs: [],
      list: [
        'Finché usi Noidue.',
        'Se il tuo partner esce dallo spazio di coppia, o se ne esci tu, le vostre risposte restano archiviate per 30 giorni, nel caso in cui ci ripensiate. Poi lo spazio si cancella, con tutto ciò che contiene.',
        'Le notifiche già inviate si cancellano dopo 30 giorni.',
        "Quando elimini un ricordo, una foto del giorno o una nota, o quando cambi o togli la foto del profilo, si cancella subito, file compreso: se l'archivio non risponde, il file si cancella al più tardi la sera stessa.",
        'Se elimini il tuo account, cancelliamo subito il tuo account, la tua foto del profilo, il tuo compleanno e il vostro spazio di coppia, con risposte, giochi, frasi, meteo, progetti, date, foto, video e le note del tuo giardino. Le copie di sicurezza tecniche si sovrascrivono entro 30 giorni.',
        'I registri tecnici si cancellano automaticamente entro 90 giorni.',
        "I conteggi sono numeri senza nomi (quante coppie, quante serate, quante volte l'app si è fermata) e restano nel tempo.",
      ],
    },
    {
      title: 'I tuoi diritti',
      paragraphs: ['In ogni momento puoi:'],
      list: [
        'accedere ai tuoi dati e riceverne una copia: in Impostazioni, «Scarica i vostri ricordi» ti dà un file con risposte, giochi, frasi, meteo, progetti, le vostre date, il tuo compleanno, le note del tuo giardino e i link per scaricare foto e video, validi 7 giorni;',
        'correggerli, o chiederci di correggerli;',
        'cancellarli: in Impostazioni, «Elimina il mio account» cancella tutto in un gesto;',
        'limitarne il trattamento o opporti al trattamento basato sul legittimo interesse;',
        'revocare un consenso (notifiche, condivisione del ciclo), senza conseguenze su ciò che è avvenuto prima;',
        'proporre reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it).',
      ],
    },
    {
      title: 'Sicurezza',
      paragraphs: [
        "Le comunicazioni tra l'app e il server sono cifrate. Foto e video stanno in un archivio privato e le note del giardino sono cifrate. Sul telefono puoi chiudere Noidue con Face ID, l'impronta o un codice. L'accesso avviene con Apple o Google: non conserviamo password.",
      ],
    },
    {
      title: 'Età minima',
      paragraphs: ['Noidue non è destinata ai minori di 18 anni.'],
    },
    {
      title: 'Modifiche',
      paragraphs: [
        "Se cambiamo questa informativa in modo importante, te lo diciamo nell'app prima che le modifiche valgano.",
        `Per scriverci: ${id.email}. Rispondiamo entro 30 giorni.`,
      ],
    },
  ];
}

export function termsSections(id: LegalIdentity): LegalSection[] {
  const owner = id.address ? `${id.name}, ${id.address}` : id.name;
  return [
    {
      title: 'Il servizio',
      paragraphs: [
        `Noidue è un'app per le coppie: una domanda ogni sera, il meteo di noi due, i progetti di vita. Il servizio è offerto da ${owner}.`,
        "Usando Noidue accetti questi termini e l'Informativa sulla privacy.",
      ],
    },
    {
      title: 'Chi può usarla',
      paragraphs: [
        'Per usare Noidue devi avere almeno 18 anni. Ogni account è personale; uno spazio di coppia unisce due account.',
      ],
    },
    {
      title: 'Il tuo account',
      paragraphs: [
        `Accedi con Apple o con Google. Tieni al sicuro il tuo telefono e il tuo account: se pensi che qualcuno li usi senza permesso, scrivici a ${id.email}.`,
      ],
    },
    {
      title: 'I vostri contenuti',
      paragraphs: [
        'Le risposte, le vostre frasi, quello che scrivete e disegnate nei giochi, il meteo, i progetti, le foto e i video restano vostri. Ci autorizzate soltanto a conservarli e a mostrarli a voi due, per far funzionare Noidue.',
        'Ognuno è responsabile di ciò che scrive e condivide: niente contenuti illegali, minacce o molestie, e solo foto e video che hai il diritto di condividere.',
      ],
    },
    {
      title: 'Uso corretto',
      paragraphs: [
        'Non provare ad accedere allo spazio di altre persone, a forzare il servizio o a usarlo per scopi diversi da quelli per cui esiste.',
      ],
    },
    {
      title: 'Uscire, eliminare',
      paragraphs: [
        'Puoi uscire dallo spazio di coppia o eliminare il tuo account in ogni momento, da Impostazioni. Se il tuo partner esce, le vostre risposte restano conservate per 30 giorni: se ci ripensate, ripartite da dove eravate.',
      ],
    },
    {
      title: 'Prezzo',
      paragraphs: [
        "Oggi Noidue è gratuita. Se un giorno proporremo un abbonamento, prezzo e condizioni saranno indicati chiaramente prima dell'acquisto, che passerà da App Store o Google Play.",
        "I codici che diamo durante le prove aprono gratis i giochi Premium, fino al giorno indicato: non si rinnovano da soli e non c'è niente da pagare.",
      ],
    },
    {
      title: 'Il servizio cambia',
      paragraphs: [
        "Noidue cresce: possiamo aggiungere, cambiare o togliere funzioni. Per le modifiche importanti, a questi termini o al servizio, ti avvisiamo nell'app prima che valgano.",
        'Possiamo sospendere un account che viola questi termini, avvisandoti quando è possibile.',
      ],
    },
    {
      title: 'Responsabilità',
      paragraphs: [
        'Facciamo il possibile perché Noidue funzioni sempre, ma non possiamo garantire un servizio senza interruzioni. Nei limiti consentiti dalla legge non rispondiamo dei danni indiretti. Restano salvi tutti i diritti che il Codice del consumo ti riconosce.',
      ],
    },
    {
      title: 'Legge applicabile',
      paragraphs: [
        'Questi termini sono regolati dalla legge italiana. Per ogni controversia è competente il giudice del luogo in cui risiedi, se sei un consumatore.',
        `Per scriverci: ${id.email}.`,
      ],
    },
  ];
}
