# « Le vostre date » et trois retouches — design

Date : 21 décembre 2026. Validé par le porteur (« Construis tout »), qui a délégué
tous les choix techniques. Sources : cahier §7 (comptes à rebours : anniversaire,
voyage, échéances ; calendrier italien San Valentino, Ferragosto, Natale), §10
(« Comptes à rebours des dates qui comptent, aussi affichés dans Oggi »), fonction
20 ; comparaison avec Paired (sa « Timeline » de dates et ses rappels) ; les trois
retouches validées le 20 décembre (FEUILLE-DE-ROUTE, tranche 7).

## Intention

Le couple retrouve ses dates importantes au même endroit, voit combien de jours
il reste, et ne les oublie plus : un rappel doux la veille. Paired le fait ; nous
le faisons en italien natif, sans rien rendre public, et avec le calendrier
italien du cahier.

## Ce que voit le couple

- **Noi, carte « Le vostre date »** (entre les projets et les cartes pratiques) :
  une liste triée par proximité, « Oggi », « Domani » ou « Tra N giorni ».
  - l'anniversaire (depuis « Insieme da ») ; le toucher ouvre « La vostra storia » ;
  - le compleanno de chacun, s'il l'a indiqué (jour et mois, jamais l'année) :
    le mien se modifie, celui du partenaire se lit seulement ; une ligne douce
    « Aggiungi il tuo compleanno » tant que le mien manque ;
  - les dates du couple (« Il primo bacio », « Il primo appuntamento »…), titre
    et jour, année facultative ; ajouter, modifier, supprimer ; 20 au plus ;
  - les fêtes du calendrier italien : San Valentino (14/02), Ferragosto (15/08),
    Natale (25/12), en lecture seule ;
  - 5 lignes d'abord, puis « Mostra tutte ».
- **Oggi, « Conti alla rovescia »** : les 3 dates les plus proches parmi les
  projets datés, l'anniversaire, les compleanni et les dates du couple ; une fête
  seulement si elle tombe dans les 30 jours (sinon elle prendrait toujours une
  place).
- **Notification la veille**, entre 10:00 et 12:00 à l'heure du couple, une seule
  par personne et par jour, jamais avec « Avvisi » coupés :
  1. anniversaire (à partir d'un an) : aux deux ;
  2. compleanno : seulement au partenaire ;
  3. une date du couple : aux deux, sans en dire le titre sur l'écran verrouillé ;
  4. San Valentino : aux deux. Pas de rappel pour Natale ni Ferragosto.
  Si plusieurs tombent le même jour, la première de cette liste l'emporte.

## Les trois retouches

1. **Privacy d'Inizio** : sous « Un avviso alle 20:30 », tant que l'interrupteur
   est allumé, un exemple de notification (« Marco ha risposto — La sua risposta
   è sigillata. Tocca a te. », avec le vrai prénom du partenaire ; sans prénom,
   l'avis de la domanda du soir). La demande du téléphone vient ensuite, au
   toucher de « Iniziamo ».
2. **« Insieme da » à la fin d'Inizio** : une ligne de plus dans le résumé « Il
   vostro inizio » de la même étape (pas d'écran en plus : on garde 4 passi).
   Déjà remplie par le partenaire : on l'affiche. Sinon « Aggiungi » ouvre un
   champ « Insieme dal », facultatif ; une date fausse arrête « Iniziamo » avec
   un message clair.
3. **Demande d'avis** : la fenêtre officielle du téléphone (expo-store-review),
   sans question avant, une seule fois par installation, 2,5 s après l'ouverture
   des deux réponses dans Domanda, quand la flamme compte au moins 7 jours.

## Choix techniques (les miens)

- `User.birthday` (`MM-DD`) : la donnée de la personne, visible de son partenaire
  comme son prénom ; effacée avec le compte. Pas d'année : on n'en a pas besoin.
- Table `CoupleDate` (`title` 1–60, `monthDay` `MM-DD`, `year` facultative entre
  1900 et l'année + 10), effacée avec l'espace (cascade). Le 29/02 se fête le 28
  les années non bissextiles. Une année future = première fois ce jour-là.
- L'état du couple (`GET /api/couple`) porte `dates`, `me.birthday` et
  `partner.birthday` : Oggi et Noi n'ont rien d'autre à charger.
- Routes : `POST /api/couple/dates`, `PATCH|DELETE /api/couple/dates/[id]`,
  `PUT|DELETE /api/me/birthday`, toutes par `coupleRoute` (connexion, CSRF), qui
  renvoient l'état du couple. Une date d'un autre couple répond 404. La limite de
  20 se vérifie sous un verrou du couple (deux ajouts en même temps n'en font pas
  21) ; au-delà : `TOO_MANY_DATES` (409). Espace fermé : `COUPLE_CLOSED`.
- Le rappel tourne dans le cron `couple-ritual` (toutes les 5 minutes) ; il ne
  charge que les couples qui ont quelque chose demain (requête filtrée sur
  `MM-DD`), clé `tomorrow:<userId>:<jour>`.
- Export : mes dates du couple et mon compleanno, jamais celui du partenaire.
  Page privacy : les dates et le compleanno.

## Hors périmètre

Rappels plusieurs jours avant, dates non annuelles (un voyage = un projet daté),
choix des fêtes affichées, âge. Packs de questions saisonniers (après le lancement).
