# Noidue — Tranche 1 : la boucle du soir (Inizio · Oggi · Domanda)

Date : 2026-12-15 · Statut : approuvé par le porteur de projet (« vas-y, c'est toi l'expert »)

## Intention

Noidue est une application mobile de couple, 100 % en italien, iOS + Android : un rituel du soir
de quelques minutes (dire comment on va, répondre à la même question à l'aveugle, garder la
flamme). Sources qui font foi : le cahier des charges v1.0 du 11/12/2026 (règles métier, périmètre)
et les maquettes de l'artefact « Mobile app design form » (apparence, textes italiens).

Cette tranche livre **la boucle complète du soir sur deux vrais téléphones** — c'est le critère de
sortie de la phase 2 du cahier (§17) et ce qui valide la technique avant le reste. Chat, Giochi, Noi
(écran complet), abonnements et suppression de compte sont des tranches suivantes.

**La règle d'or** (§1, §8) : jamais une réponse du partenaire visible — ni texte, ni longueur, ni
début, ni aperçu de notification — avant que les deux aient répondu. Elle est garantie **par le
serveur** (il ne renvoie jamais le texte d'une réponse scellée à l'autre partenaire tant que la
sienne n'est pas scellée), pas par l'écran.

## Objectifs de la tranche

1. **Inizio** (4 passi des maquettes) : connexion Apple / Google ; code couple + invitation WhatsApp
   + saisie du code ; états attente / code erroné / invitation expirée / espace complet / couple
   relié ; projets de vie (choix, « Quando? », « Primo passo », « Lo facciamo dopo ») ; Privacy e
   via (Face ID, heure du rituel 20:30 modifiable, résumé) ; écran « Benvenuti ».
2. **Oggi** : salut + date, Meteo di noi (5 humeurs, ciel combiné, historique 7 jours), Fiamma di
   oggi, carte Domanda del giorno, « Il vostro momento » / « Inizia il rituale », action douce si
   l'humeur du partenaire est basse, « Ti penso » (vibration + cœur chez l'autre). États : soir,
   matin, question répondue, premier jour, chargement, hors ligne.
3. **Domanda** : question du jour, réponse, scellage, attente du partenaire (voile de taille fixe),
   révélation simultanée (fondu 400 ms), archive des réponses passées avec filtres par thème.
4. **Notifications push** : question du soir à l'heure du couple, « partenaire a répondu » (sans
   contenu), relance à 22:30 (jamais après 23:30), humeur du partenaire (regroupée < 1 h),
   « Ti penso ».
5. **Hors ligne tolérant** : réponse et humeur saisies sans réseau gardées sur le téléphone et
   envoyées au retour du réseau, sans doublon.
6. Barre d'onglets à 5 entrées (Oggi, Domanda, Chat, Giochi, Noi) ; Chat / Giochi / Noi affichent
   un écran « in arrivo » sobre dans cette tranche.

## Non-objectifs (tranches suivantes)

Chat (messages, vocaux, appels), Giochi, écran Noi complet (souvenirs, projets détaillés,
épargne), parcours 7 jours, comptes à rebours, abonnements stores + règle 1 abonnement = 2,
suppression de compte et export, désappariement, coach, jardins secrets. Les 360 questions
définitives (contenu humain, relu par un natif).

## Anti-objectifs

- Toute fuite d'une réponse scellée (API, notification, cache, journaux) = échec, même si « ça marche ».
- Aucun texte anglais ou technique visible ; aucune erreur brute à l'écran.
- Aucun contenu généré par une IA présenté comme définitif : les questions et ciels de démo sont
  marqués « à relire par un natif ».

## Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| **A. Expo (React Native) + serveur izikit étendu** *(retenue)* | Une base iOS + Android ; même langage (TypeScript) que le serveur ; Face ID, notifications, achats intégrés disponibles ; réutilise auth, Sentry, cron, outbox, Neon déjà en place | Il faut ajouter au serveur la connexion mobile et le domaine couple |
| B. Expo + Supabase / Firebase | Temps réel et auth clés en main | Jette le serveur izikit ; règles d'accès dans un langage à part ; un fournisseur de plus |
| C. Flutter + izikit | Rendu très fidèle | Deuxième langage (Dart) ; rien de partagé avec le serveur |

Choix : **A**, par le développeur (le porteur de projet a délégué le « comment »). Le §14 demande
« framework multiplateforme mature » et « backend hébergé et géré » : Expo + Vercel/Neon y répond.

## Architecture

```
izikit/
├── frontend/        serveur Next.js (déjà là) — on ajoute le domaine Noidue
└── mobile/          NOUVEAU — application Expo (React Native, TypeScript, expo-router)
```

- `mobile/` devient un second paquet du workspace pnpm.
- **Le serveur reste la seule source de vérité.** Le mobile n'accède jamais à la base directement.
- Fichiers protégés d'izikit (CLAUDE.md) : **aucun n'est modifié**. On utilise leurs exports
  (`createAccessToken`, `createRefreshToken`, `verifyRefreshToken`, `requireAuth` qui accepte déjà
  `Authorization: Bearer`).

### Connexion mobile (sans cookies)

Nouvelles routes `/api/mobile/auth/*` :
- `POST /api/mobile/auth/apple` et `/google` : le téléphone obtient un *ID token* natif (Apple /
  Google), le serveur le vérifie avec `jose` contre les clés publiques du fournisseur (audience =
  nos identifiants d'app), refuse tout e-mail non vérifié côté Google, crée ou retrouve
  l'utilisateur (lien par e-mail, via `OAuthAccount`), renvoie `{accessToken, refreshToken}` en JSON.
- `POST /api/mobile/auth/refresh` : refresh token dans le corps → nouvelle paire.
- `POST /api/mobile/auth/dev` : **uniquement si `NOIDUE_DEV_LOGIN=1`** (jamais en production —
  refus explicite si `NODE_ENV=production`) : connexion par prénom pour tester sur deux téléphones
  avant d'avoir les comptes Apple / Google.
- Les jetons sont rangés dans `expo-secure-store` (trousseau iOS / Keystore Android).
- CSRF : le mobile n'a pas de cookie ; `verifyCsrf` passe quand l'en-tête est présent sans cookie —
  le client mobile envoie un en-tête `x-csrf-token` fixe. Pas de modification de `verifyCsrf`.

### Modèle de données (ajouts Prisma)

- `User` : + `firstName`, `pushToken`,
  `lockEnabled`.
- `Couple` : `id`, `inviteCode` (unique, format `G&M-214`), `inviteExpiresAt` (7 jours),
  `startedAt`, `timezone` (défaut `Europe/Rome`), `ritualTime` (défaut `20:30`), `premiumUntil`
  (réservé), `trialEndsAt`.
- `CoupleMember` : `coupleId`, `userId` **unique** (un compte = un seul couple), `joinedAt`.
- `LifeProject` : `coupleId`, `type` (MATRIMONIO, VIAGGIO, CASA, BEBE, STUDI, NUOVA_VITA, ALTRO),
  `title`, `targetLabel` (texte libre « maggio 2027 »), `firstStep`.
- `DailyQuestion` : `coupleId`, `day` (date locale du couple), `questionId` ; unique (couple, day)
  et (couple, questionId) → jamais deux fois la même question.
- `Answer` : `coupleId`, `day`, `userId`, `text`, `sealedAt`, `clientId` (idempotence) ; unique
  (couple, day, user).
- `Mood` : `coupleId`, `userId`, `day`, `value` (SERENO, FELICE, STANCO, PIOVOSO, TEMPESTOSO),
  `updatedAt` ; unique (couple, user, day).
- `DayRecord` : `coupleId`, `day`, `bothPresent`, `bothAnswered` → flamme et série.
- `PushLog` : dédoublonnage des push (type, couple, jour, destinataire).

**Contenu** : `frontend/content/questions.it.json` et `frontend/content/cieli.it.json`, versionnés,
servis par le serveur (ajouter du contenu ne demande aucune mise à jour de l'app). Chaque question :
`id`, `numero`, `tema`, `registro`, `ordine`, `livello`. La tranche livre **30 questions de démo**
(issues des exemples du cahier + rédigées pour le prototype), marquées `daRivedere: true`, et les
15 ciels combinés des maquettes.

### Règles métier implémentées

- **Jour du couple** : date calendaire dans le fuseau du couple. La question du jour est attribuée
  à la première demande du jour (ordre du catalogue, en sautant les questions déjà posées).
- **Réponse** : `POST /api/couple/answers` scelle immédiatement (le brouillon vit sur le téléphone).
  Une réponse scellée ne se modifie plus (409 `ALREADY_SEALED`). Idempotente via `clientId`.
- **Lecture** : `GET /api/couple/today` renvoie pour le partenaire seulement
  `{ hasAnswered: boolean }` tant que je n'ai pas répondu ; les deux textes dès que les deux sont
  scellés. Un test automatisé vérifie que le texte du partenaire n'apparaît nulle part dans la
  réponse JSON avant mon scellage.
- **Révélation < 5 s** : quand le partenaire scelle, push silencieux + l'écran Domanda ouvert
  interroge le serveur toutes les 3 s (seulement pendant l'attente, écran au premier plan). Pas de
  fournisseur temps réel dans cette tranche (Ably reste l'option si la mesure ne tient pas).
- **Flamme** : +1 pour chaque jour où les deux partenaires ont fait au moins un geste du rituel
  (humeur ou réponse) ; retombe à 0 si un jour complet passe sans. **Série** : jours consécutifs où
  les deux ont répondu ; « au sûr » jusqu'à minuit (heure du couple).
- **Couple incomplet** : météo et question bloquées, écran d'attente + « Reinvia l'invito ».
- **Code couple** : 6 caractères affichés `G&M-214` (initiales + 3 chiffres + suffixe aléatoire
  côté serveur pour l'unicité). Expiration 7 jours ; un compte déjà dans un couple → « Questo
  spazio è già al completo » sans révéler l'autre couple.
- **Invitation WhatsApp** : lien `https://<domaine>/invito/<code>` qui ouvre l'app (lien profond
  `noidue://invito/<code>`) ou, à défaut, une page simple vers les stores.

### Notifications

Cron Vercel `couple-ritual` toutes les 5 minutes : envoie la question du soir aux couples dont
l'heure est atteinte, la relance de 22:30 et la « flamme en danger » (regroupées), via le service
push d'Expo, en passant par l'outbox d'izikit (pas d'effet de bord hors transaction). Dédoublonnage
par `PushLog`. Les textes push sont en italien et **ne contiennent jamais** le contenu d'une réponse.

### Application mobile

- Expo SDK récent, `expo-router` (onglets), TypeScript strict.
- Polices Cormorant Garamond + Nunito (`@expo-google-fonts`), palette du §4 (crème #FDF7EE,
  terracotta #C4663B, texte bouton #B05831, bordeaux #6E2434, rose poudré #E9C3C0, sauge #7E8F6E,
  encre #2B211E).
- Icônes SVG et monogramme repris de l'artefact de maquettes (`project/assets/`).
- Écrans reproduits fidèlement depuis les maquettes ; textes italiens repris à l'identique.
- Données : TanStack Query + file d'attente hors ligne persistée (AsyncStorage) pour réponses et
  humeurs.
- Face ID / code : `expo-local-authentication`, verrou à la réouverture si activé.
- Haptique « Ti penso » : `expo-haptics` à la réception.
- Les cinq humeurs suivent **les maquettes** (Sereno, Felice, Stanco, Piovoso, Tempestoso) et non
  la liste du cahier (Sereno, Nuvoloso, Stanco, Piovoso, Notte) — *choix du développeur* : les
  maquettes sont plus récentes et leurs 15 ciels sont déjà écrits. Humeurs basses : Stanco,
  Piovoso, Tempestoso.

## Tests et vérification

- Serveur : tests Vitest pour chaque route (règle d'or, scellage, idempotence, flamme / série,
  codes couple, fuseaux), tripwire `runtime='nodejs'` respecté ; `pnpm format && lint && typecheck
  && test` verts.
- Mobile : typecheck + tests des fonctions pures (ciel combiné, file hors ligne, dates) ; rendu
  vérifié en version web d'Expo par captures comparées aux maquettes.
- Boucle de bout en bout : script qui simule deux partenaires contre le serveur (connexion dev,
  appariement, humeurs, réponses, révélation, flamme).
- Essai sur deux vrais téléphones : fait par le porteur de projet avec Expo Go, guide pas à pas fourni.

## Ce qui dépend du porteur de projet (hors code)

- Compte Neon (base) et Vercel (hébergement) — gratuits pour démarrer ; `/setup-kit` guide.
- Compte Apple Developer (99 €/an) pour la connexion Apple et la publication iOS ; identifiants
  Google Cloud pour la connexion Google. En attendant : connexion de test.
- Nom de domaine (pour les liens d'invitation) — `noidue.app` d'après la maquette.
- Relecture native des questions et des ciels.

## Laissé au développeur

Découpage exact des composants, noms de fichiers, bibliothèques secondaires, format interne de la
file hors ligne, intervalle exact du cron (≤ 5 min).
