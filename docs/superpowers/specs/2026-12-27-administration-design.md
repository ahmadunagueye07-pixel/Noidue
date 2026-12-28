# L'administration de Noidue — design (tranche 8, maquette 09)

Demande du porteur, 27 décembre 2026 : « Oui go, construis l'administration ».
Ce document complète le plan court du 19 décembre
(`docs/superpowers/plans/2026-12-19-tranche-8-admin.md`) et le remplace là où
ils diffèrent.

## Pourquoi

Le porteur de projet doit pouvoir répondre seul à trois questions, depuis son
téléphone ou un ordinateur, en français ou en italien :

1. **Est-ce que les couples reviennent ?** (tableau de bord, seuils du §18)
2. **Est-ce que quelque chose est cassé ?** (supervision : « toute erreur
   serveur ou crash remonté doit être visible par le porteur de projet avant
   que les couples ne la signalent », §14)
3. **Est-ce que l'abonnement marche ?** (abonnements, coupons, codes bêta)

Critère de sortie : les 15 états de la maquette sont conformes, et aucun écran
ne permet de lire le contenu d'un couple.

## Ce que l'administration ne fera jamais

- Montrer une réponse, un prénom, une adresse, une photo, un titre de projet ou
  l'identité d'un couple. Rien de tel n'entre dans ses tables ni dans ses pages.
- Inventer un chiffre. Ce qui n'est pas mesuré s'affiche « — », avec la raison.
- Mélanger la bêta et la production : ce sont deux serveurs et deux bases.
- Donner un pouvoir sur les comptes (pas de liste d'utilisateurs, pas de
  suppression) : ce n'est pas dans la maquette, et ce serait une porte de plus.

## Approches

| | Principe | Pour | Contre |
|---|---|---|---|
| **A. Pages rendues par le serveur (retenue)** | Chaque page lit ses chiffres dans une couche réservée au serveur, vérifie la session elle-même, et n'envoie au navigateur que des textes prêts à afficher. Les écritures passent par des routes JSON. | Rien de sensible n'arrive dans le navigateur ; « Chargement » et « Données indisponibles » sont prévus par Next.js ; les textes et les calculs sont des fonctions pures, testées sans navigateur. | Deux familles de fichiers (pages et routes). |
| B. Une page unique qui appelle une API | Le navigateur charge des chiffres bruts et les met en forme. | Une seule façon de lire. | Une API de lecture de plus à protéger ; la mise en forme échappe à nos tests (pas de tests de composants dans ce dépôt). |
| C. Un outil de tableau de bord du commerce | On branche l'outil sur la base. | Rapide. | Il montre les lignes brutes, donc le contenu des couples. Refusé. |

**Entrer.** Trois façons ont été pesées :

- *Le rôle d'administrateur du starter* : un jeton volé suffit pour créer un
  autre administrateur par les routes `/api/admin/*`, sans la deuxième étape.
  Refusé. **Personne ne reçoit de rôle en base**, ces routes restent fermées.
- *La session de l'app* transformée en session d'administration : elle s'obtient
  aussi par d'autres chemins que Google. Refusé.
- **Retenue : une porte à part.** Une adresse déclarée dans la configuration du
  serveur (`NOIDUE_ADMIN_EMAILS`), prouvée par Google au moment même, puis un
  code à 6 chiffres. Une session en base, qu'on peut couper.

## Entrer (états « Connexion », « Vérification… », « Accès refusé »)

1. **Premier pas.** « Continuer avec Google » : l'administration fait son propre
   aller-retour avec Google (état, PKCE, nonce, signature du jeton vérifiée) et
   n'ouvre aucune session de l'app. L'adresse doit être vérifiée par Google et
   figurer dans `NOIDUE_ADMIN_EMAILS`. Sinon : « Accès refusé », et aucun compte
   n'est créé.
   - *Serveur d'essai seulement* (local, ou déploiement `preview` de Vercel) :
     un **code d'administration** (`NOIDUE_ADMIN_TEST_CODE`, 12 caractères au
     moins), distinct du code de l'app : les testeurs de l'app n'entrent pas.
     Jamais en production.
   - *Apple* : le bouton viendra avec le compte Apple Developer. On ne montre
     pas un bouton qui ne mène nulle part.
2. **Deuxième pas.** Un code à 6 chiffres d'une application d'authentification
   (RFC 6238 : SHA-1, 30 secondes, un pas de tolérance, un code ne sert qu'une
   fois : un code juste mais déjà utilisé est dit tel quel, pas « incorrect »).
   Cinq essais par quart d'heure, comptés en base, même en parallèle.
   - *Première fois* (page qui n'est pas dans la maquette, même style) : un QR
     code, un lien qui ouvre directement l'application quand on est sur son
     téléphone, et la clé à copier. Le secret proposé appartient à cette session
     et n'est gardé, chiffré (`NOIDUE_DATA_KEY`), qu'une fois un code confirmé.
   - *Téléphone perdu* : `NOIDUE_ADMIN_TOTP_RESET` reçoit une date. Les
     vérifications activées avant elle ne valent plus, et la page de première
     fois revient. Seule la personne qui tient l'hébergement peut le faire.
   - *Compte effacé dans l'app* : tant que l'adresse figure dans
     `NOIDUE_ADMIN_EMAILS`, tout ce qui est de l'app est effacé, mais l'adresse et
     sa clé restent. Sinon, le premier pas suffirait pour choisir un autre
     deuxième pas.
3. **La session.** Un jeton aléatoire dans un cookie `httpOnly`, `Secure`,
   `SameSite=Lax` ; seule son empreinte est en base. Un nouveau jeton à chaque
   pas. Elle se ferme après **30 minutes sans geste** (la relecture automatique
   d'une page n'est pas un geste), après 12 heures dans tous les cas, à la
   déconnexion, si l'adresse n'est plus déclarée, si le compte est suspendu,
   supprimé ou déconnecté partout.
4. **Écrire.** En-tête anti-CSRF du projet et même origine exigés ; chaque
   écriture laisse une ligne d'audit (`logAdminAction`).
5. **Les pages** ne sont ni gardées en cache, ni référencées, ni affichables
   dans un cadre, et une politique de contenu (CSP) à jeton unique les protège.

## Bêta et production

`NOIDUE_STAGE` dit ce qu'est le serveur : `beta` ou `production` (par défaut :
production sur le vrai déploiement Vercel, bêta partout ailleurs). Le bouton
« Bêta / Production » mène à l'adresse de l'autre serveur
(`NOIDUE_ADMIN_OTHER_URL`) ; sans adresse, il explique que l'autre n'est pas
encore branché.

Sur le **serveur d'essai**, le bouton change seulement la vue, sur les mêmes
comptes d'essai, et un bandeau le dit : le porteur peut parcourir les 15 états
sans attendre le lancement.

« Jour X sur 14 » se compte depuis `NOIDUE_START_DAY`, ou à défaut depuis le
premier jour d'un couple relié.

## Les compteurs

Une seule table, `DailyCounter (jour, nom, valeur)`. Deux sources :

- **des événements**, ajoutés au moment où ils arrivent : réponses 503 et 500,
  sessions et plantages de l'app (par système) ;
- **un relevé de chaque jour**, calculé en base sans lire un seul contenu :
  comptes, couples reliés, nouveaux couples, couples avec un projet dès
  l'inscription, couples actifs, flammes, jours complétés à deux, météos,
  projets, étapes, Premium, essais, couples encore là à 30 jours.

Un jour est relu pendant trois jours (une réponse écrite hors ligne arrive
après), puis il est figé. Un compteur ne redescend pas : un couple qui efface
son compte n'efface pas l'histoire, et l'histoire ne garde rien de lui. La
tâche du soir fait le relevé ; ouvrir le tableau de bord le complète s'il
manque (le serveur d'essai n'a pas de tâche programmée).

**Définitions**, écrites aussi à l'écran :

| Mot | Sens |
|---|---|
| Actif un jour | au moins l'un des deux a répondu, donné son météo ou joué (ce que compte déjà la flamme) |
| Encore actif (bêta) | un signe sur les 3 derniers jours |
| Actif cette semaine (production) | un signe sur les 7 derniers jours |
| Flamme vivante | les deux présents aujourd'hui, ou hier |
| Jour complété | les deux ont répondu à la question du soir |
| Projet dès l'inscription | créé au plus tard le lendemain du premier jour à deux |
| Rétention à 30 jours | un signe entre le 24e et le 30e jour |

## Supervision

**Ce qui lève une alerte** (jamais le texte d'une erreur, seulement son nom, son
code et la route sans identifiant) :

| Alerte | Niveau | Service |
|---|---|---|
| Réponse 503 | Critique | Médias ou serveur |
| Connexion Google ou Apple impossible (leurs clés ne répondent plus) | Critique | Connexion |
| L'horloge du soir ne passe plus | Critique | Notifications |
| Erreur 500 | Attention | Serveur |
| Le service d'envoi des notifications ne répond pas, ou en abandonne une | Attention | Notifications |
| L'app s'est arrêtée d'un coup | Attention | App |
| Notification du soir en retard de plus de 5 minutes | Info | Notifications |

Une même panne = une alerte et un compte, pas cent lignes. « Couples concernés »
se compte avec des empreintes à clé, effacées dès que l'alerte est traitée.
Noter une panne ne ralentit ni ne fait échouer la requête. Une alerte traitée
qui revient ouvre une nouvelle alerte.

**Notifications à l'heure** : l'heure prévue est gardée avec la notification du
soir ; est « à l'heure » celle partie au plus une minute d'horloge après.

**Plantages de l'app** : le téléphone sait, à son ouverture, si la fois d'avant
s'est terminée normalement. Il envoie alors un compte anonyme : système, version
du système, version de l'app, nombre de sessions, nombre d'arrêts brusques, et
le nom technique de l'erreur s'il est connu. Ni compte, ni modèle du téléphone,
ni texte.

**Services** : « Opérationnel », « Dégradé » (une alerte sur ce service dans
l'heure), et un troisième mot que la maquette n'a pas, « Pas encore branché »,
pour ce qui attend une clé ou la tranche 7. La ligne « Appels audio et vidéo »
(V2) est retirée.

**Être prévenu** : une notification du navigateur (Web Push), qui arrive même
administration fermée et sans attendre Firebase ; et un e-mail quand Resend est
branché. Une seule fois par alerte, selon le niveau choisi. Si la base elle-même
ne répond plus, l'e-mail part quand même.

## Abonnements

- **Avant la tranche 7 il n'y a aucun paiement.** Chiffre d'affaires,
  conversion, désabonnements et utilisations des coupons s'affichent « — » avec
  « Arrive avec les abonnements des stores ». Couples Premium et couples en
  essai sont de vrais comptes.
- **Prix** : 7,99 €/mois et 39,99 €/an (décision du 20 décembre ; la maquette
  écrit encore 44,99 €).
- **Coupons** (production) : créer, modifier, couper, copier, avec l'aperçu du
  prix. Modifier garde la date de fin, sauf si on en choisit une autre. Leur
  application au paiement est la tranche 7, et l'écran le dit.
- **Codes Premium bêta** : `ND-BETA-XXXX`, à créer par 1, 5 ou 10, pour 1, 3 ou
  6 mois. Ils marchent pour de vrai : l'app gagne un lien « Hai un codice? »
  sous les formules Premium, et le code ouvre Premium aux deux. L'administration
  sait qu'un code a servi et jusqu'à quand, pas à qui.

## Écarts assumés avec la maquette

Le lien « Toutes les maquettes », les notes de conception et les appels ne sont
pas repris. L'icône est celle de Noidue. S'ajoutent : la page de première
vérification, le troisième état des services, « garder la date » dans la
modification d'un coupon, et les raisons à côté des « — ».

## Contraintes

- Fichiers protégés du starter intouchés (`CLAUDE.md`), `instrumentation.ts`
  compris : les pannes se notent dans les enveloppes de Noidue.
- Pas de neuvième tâche programmée : les tâches `couple-ritual` et `push-drain`
  suffisent.
- Migration uniquement additive (tables nouvelles, une colonne facultative).
- Une seule dépendance ajoutée : `uqr` (QR code, sans dépendance, licence MIT).
  La vérification en deux étapes et le Web Push s'écrivent avec `node:crypto`
  et `jose`, déjà là, et se vérifient sur les vecteurs des normes.
- Une page relue chaque minute suffit : pas de service temps réel.

## Ce qui ne pourra pas être vérifié ici

La vraie connexion Google (il faut les clés), l'arrivée d'une notification sur
un vrai téléphone, un e-mail réel, et l'italien par une personne native.
