# Noidue — guide du porteur de projet

Ce guide explique, sans jargon, comment essayer Noidue sur votre ordinateur et
sur deux téléphones. Pour la mise en ligne et les stores, voir [STORES.md](STORES.md).

## 1. Ce qui est construit

- **Inizio** : connexion (Apple, Google, ou accès de test), création de l'espace
  du couple, invitation par code ou par WhatsApp, projets de vie, confidentialité
  (avec un exemple d'avviso avant la demande du téléphone), écran « Benvenuti ».
  Quand l'autre rejoint l'espace, l'écran d'attente s'ouvre tout seul.
- **Lien d'invitation (Marco)** : « Giulia ti aspetta », connexion, puis
  « Entra nello spazio con Giulia » ; un compte déjà connecté confirme toujours
  avant d'entrer. Invitation expirée, espace complet ou déjà en couple : un
  écran calme pour chaque cas.
- **Oggi** : le **cœur de la semaine** que vous tissez à deux, et le rituel du
  soir, avec un seul bouton pour la prochaine chose à faire ; dessous, votre
  parcours et la flamme ; puis trois lignes, une par pilier : **Ascoltarsi** (la
  météo de vous deux), **Giocare** (la partie qui vous attend ou la sfida),
  **Costruire** (la date la plus proche ou vos projets).
- **« A doppio filo », le cœur tissé à deux** : chaque soir, chaque personne a un
  fil, à la couleur de sa météo. Répondre à la question le fait traverser le
  cœur ; quand les deux ont répondu, les fils se croisent et les réponses
  s'ouvrent. Le dimanche soir, le cœur est fini : « Il bollettino della domenica »
  raconte la semaine comme une météo, et le lundi un nouveau cœur commence.
  Toucher un fil ramène sa soirée. Un soir manqué laisse un fil pâle, sans
  reproche.
- **« La frase a metà »** : du mercredi soir au dimanche, chaque personne écrit une
  moitié de phrase sans voir l'autre. Réunies, elles font l'ourlet doré du cœur.
- **« I vostri cuori »** (dans Noi) : tous vos cœurs, semaine après semaine, une
  image pour chacun et une affiche A4 des 52 derniers. Il n'y a que des prénoms,
  des dates et des couleurs, jamais une réponse du soir ; la phrase a sa propre
  image, seulement si vous la demandez.
- **Domanda** : la question du soir, la réponse **scellée**, l'invitation à
  découvrir quand les deux ont répondu, les réactions, une question douce pour
  continuer, puis l'archive par thème. 360 questions : aucune ne revient avant
  que vous les ayez toutes vues.
- **Giochi** : dix jeux qui se jouent vraiment à deux, chacun sur son téléphone
  et à son rythme, plus la sfida della settimana. Personne ne gagne contre
  l'autre. Deux jeux (« Desideri » et « Sfida serale ») demandent l'abonnement,
  qui viendra à la tranche 7 : ils ne s'ouvrent pas encore.
- **Noi** : la météo à deux et la semaine, les projets (étapes, responsable,
  échéance, fonds d'épargne), « Le vostre date » avec un rappel la veille, les
  souvenirs en photos et vidéos, la photo du jour, le jardin secret et le partage
  du cycle (seul le prochain début, avec accord explicite).
- **Impostazioni** : photo de profil, heure du rituel, avvisi, météo du matin,
  verrou, export des souvenirs, quitter l'espace, se déconnecter, supprimer le
  compte. « Esci » déconnecte le compte sur **tous** ses téléphones et coupe ses
  notifications.
- **Verrou** (proposé à la fin de l'accueil, réglable dans Impostazioni) :
  Face ID ou l'empreinte, et un code à 4 chiffres propre au téléphone (le seul
  moyen si le téléphone n'a pas de biométrie, et dans l'aperçu web). À
  l'ouverture et au retour après plus de 5 minutes. 5 codes faux : une minute
  de pause ; 10 : on se reconnecte. « Codice dimenticato? » : on se reconnecte,
  puis on choisit un nouveau code. Le désactiver demande le code.
- **Notifications** : la question du soir, « X a répondu », rappel, humeur,
  « Ti penso », « tocca a te » dans un jeu ou pour la phrase à moitié, une date le
  lendemain. Toucher une
  notification ouvre le bon écran. L'app n'en dépend pas : ouverte, elle montre
  seule, en une quinzaine de secondes, ce que l'autre vient de faire.
- **Les cœurs** : « Ti penso » part du bouton et arrive sur le téléphone de
  l'autre, où le cœur de la semaine bat deux fois ; deux moitiés se rejoignent
  quand vos réponses s'ouvrent. Ils se taisent si le téléphone demande de réduire
  les animations.
- Le Chat est gardé pour la V2 : la V1 a 4 onglets (Oggi, Domanda, Giochi, Noi).

**Règle d'or, vérifiée par des tests automatiques et dans le navigateur :** la réponse de
l'autre ne quitte jamais le serveur tant que vous n'avez pas scellé la vôtre.

## 2. Voir l'app sur votre ordinateur (le plus simple)

Il faut installer une fois : **Node.js** (version « LTS », sur nodejs.org) et **Git**
(sur git-scm.com). Puis, dans un terminal :

```bash
git clone https://github.com/ahmadunagueye07-pixel/Noidue.git
```

```bash
cd Noidue
```

```bash
git checkout claude/noidue-mobile
```

(cette ligne n'est plus utile une fois la Pull Request fusionnée)

```bash
corepack enable
```

```bash
pnpm install
```

```bash
pnpm noidue:local
```

La première fois, la commande s'arrête et vous demande l'adresse de votre base
Neon : ouvrez https://console.neon.tech, votre projet, bouton **Connect**,
copiez la chaîne `postgresql://…` et collez-la dans le fichier `frontend/.env`,
entre les guillemets de `DATABASE_URL=""`. Relancez `pnpm noidue:local`.

Ouvrez ensuite **http://localhost:8081** dans votre navigateur. Touchez
**« Accesso di prova »** et tapez un prénom. Pour jouer le partenaire, ouvrez
une **fenêtre de navigation privée** à la même adresse, avec un autre prénom.

Pour voir la question du soir tout de suite, choisissez une heure du rituel
déjà passée. Pour tout arrêter : **Ctrl + C** dans le terminal.

### Sur deux téléphones (même Wi-Fi que l'ordinateur)

1. Installez **Expo Go** sur les deux téléphones (App Store / Play Store).
2. Trouvez l'adresse IP de l'ordinateur sur le Wi-Fi (ex. `192.168.1.20`).
3. Lancez le serveur avec `pnpm noidue:local`, puis dans un 2e terminal :
   ```bash
   cd mobile && EXPO_PUBLIC_API_URL=http://192.168.1.20:3000 npx expo start --port 8082
   ```
4. Scannez le QR code avec chaque téléphone, puis « Accesso di prova ».

> Sur votre ordinateur, l'accès de test est ouvert. Sur le vrai serveur en ligne,
> il est **toujours coupé**, par sécurité. Seul le serveur de test (ci-dessous)
> l'ouvre, et seulement avec un code.

### Essayer sur un téléphone Android, avec le serveur de test

Un **serveur de test** tourne sur Vercel (déploiement « Preview », projet
`noidue-test`). Il a sa propre base de données (branche Neon « test ») : rien
ne s'y mélange avec les vraies données.

1. Installez l'APK de test (lien donné par Claude, ou sur expo.dev → projet
   `noidue` → **Builds**). Sur le téléphone, autorisez le navigateur à installer
   des « applications de sources inconnues » quand Android le demande. Une
   nouvelle version remplace l'ancienne sans la désinstaller (même signature) :
   la session reste ouverte et l'espace de couple ne change pas.
2. Ouvrez Noidue, touchez « Accesso di prova », tapez un prénom et le
   **codice di prova**. Les tirets et les majuscules ne comptent pas.
3. Faites de même sur le deuxième téléphone, puis rejoignez l'espace avec le code
   d'invitation. Sans deuxième téléphone : « Noidue 2 », juste en dessous.

### Essayer à deux avec un seul téléphone (« Noidue 2 »)

**Noidue 2** est une deuxième copie de l'app de test, installée à côté de la
première. Elle a son propre nom, un fond d'icône vert pâle et ses propres
données : pour le téléphone, ce sont deux apps différentes, comme deux
téléphones. Vous jouez une personne dans Noidue et l'autre dans Noidue 2, et vous
passez de l'une à l'autre avec le bouton des apps récentes d'Android.

1. Installez l'APK de Noidue 2 comme la première (lien donné par Claude, ou
   expo.dev → projet `noidue` → **Builds**, profil `preview-second`).
2. Dans **Noidue** : votre compte de test et votre espace. Prenez le code
   d'invitation à 6 caractères : bouton « Copia » sur l'écran « Collega », ou
   « Codice di riserva » une fois l'invitation envoyée.
3. Dans **Noidue 2** : « Accesso di prova » avec **un autre prénom** (par exemple
   Marco) et le codice di prova. Le même prénom ouvrirait le même compte. Puis
   « Ho già un codice » : « Incolla il codice » si vous l'avez copié, sinon
   tapez-le.
4. Les deux apps sont reliées : chacune voit l'autre comme partenaire.

La question du soir sans attendre 20 h : dans l'une des deux apps, Impostazioni
→ « Domanda della sera » → « La domanda tra 2 minuti » (seulement dans les
versions de test). Deux minutes plus tard, elle arrive dans les deux apps. Il y
a une question par jour ; l'heure choisie reste pour les jours suivants, et le même
menu remet une heure du soir (20:00 à 21:30).

### Voir le cœur se tisser

Avec les deux apps reliées :

1. Choisissez une humeur dans chacune : les deux fils attendent au bord du cœur,
   à la couleur de chaque humeur.
2. Avancez la question (« La domanda tra 2 minuti ») et répondez dans Noidue :
   votre fil traverse.
3. Répondez dans Noidue 2, puis revenez dans Noidue : au bout de quelques
   secondes, l'autre fil traverse et l'app vous invite à ouvrir les réponses.
4. Touchez le cœur : c'est la page de la semaine. Touchez un fil : sa soirée
   revient. Pour celle de ce soir, « Apri la domanda » mène à la question.
5. **Du mercredi, à l'heure de la question, au dimanche :** une fois que vous avez
   répondu à la question du soir, « La frase a metà » apparaît dans Oggi et à la
   fin de la soirée. Écrivez une moitié dans chaque app.
6. **Le dimanche,** quand les deux ont répondu : le cœur est fini, avec son
   bulletin, « Tenetelo » pour le ranger dans la collection, son image et l'affiche.

Vos soirées déjà faites ont leur cœur aussi : Noi → « I vostri cuori ».

Pour garder une image sur Android, « Condividi l'immagine » ouvre le menu de
partage du téléphone : choisissez Google Photos, Drive, WhatsApp ou l'impression.

### Comment les versions de test sont faites

**Noidue 2 :** le profil EAS `preview-second` est le profil `preview` plus
`NOIDUE_SECOND_COPY=1`, que lit `app.config.ts` (nom « Noidue 2 », identifiant
`app.noidue.test2`). Même code, même serveur de test. Avec le profil
`production`, cette variable arrête le build : jamais sur les stores. Un lien
`noidue://` (invitation) fait demander à Android quelle app l'ouvre.

Comment ça marche :

- Le serveur de test n'ouvre l'accès qu'avec trois conditions réunies :
  `NOIDUE_DEV_LOGIN=1`, un déploiement « Preview » (`VERCEL_ENV=preview`) et un
  `NOIDUE_DEV_LOGIN_CODE` d'au moins 12 lettres ou chiffres. Sans le bon code,
  il répond `403 TEST_CODE_INVALID`.
- L'APK de test est construit avec le profil `preview` et deux variables EAS de
  l'environnement « preview » : `EXPO_PUBLIC_API_URL` (l'adresse du serveur de
  test) et `EXPO_PUBLIC_DEV_LOGIN=1` (affiche « Accesso di prova »).
- Pas de notifications pendant ce test : ni clés Firebase, ni tâches
  automatiques (le plan gratuit de Vercel ne les lance qu'une fois par jour).
- Mettre à jour le serveur de test : un nouveau déploiement « Preview » du projet
  `noidue-test`, fait du code enregistré (le dernier commit), où
  `frontend/vercel.json` est remplacé, pour ce test seulement, par cette version
  sans tâches automatiques (le plan gratuit refuse celles qui tournent chaque
  minute) :

  ```json
  {
    "regions": ["cle1"],
    "installCommand": "pnpm install --frozen-lockfile --filter frontend...",
    "buildCommand": "pnpm run db:migrate:deploy && pnpm run build"
  }
  ```

  La région `cle1` est à côté de la base. Les migrations passent pendant la
  construction, sur la branche « test » seulement. Ensuite, l'adresse
  `noidue-test-65nq.vercel.app` est rattachée au nouveau déploiement ; l'app de
  test n'a pas besoin d'être reconstruite.
- Test automatique à deux contre le serveur de test :
  `APP_URL=https://<serveur-de-test> NOIDUE_DEV_LOGIN_CODE=<code> pnpm smoke:noidue`.

Limites d'Expo Go : la connexion Apple ou Google, Face ID et les notifications
push ne marchent que dans une vraie build de l'app (voir [STORES.md](STORES.md)).
Dans Expo Go, le bouton Google n'apparaît pas.

### Votre photo de profil

Chacun ajoute **sa propre** photo, depuis son propre téléphone : jamais celle de
l'autre. Avec un seul téléphone, mettez une photo dans Noidue, puis une autre
dans Noidue 2.

1. Impostazioni → touchez votre rond (ou le lien « Aggiungi la tua foto » juste
   en dessous).
2. « Scatta una foto » ou « Scegli dalla galleria ». Le téléphone redessine la
   photo sans ses informations cachées (lieu, appareil) avant de l'envoyer.
3. La photo remplace votre initiale partout : Oggi, Noi, Domanda et
   Impostazioni. Dans l'autre app, elle apparaît à la place de votre initiale.
4. « Cambia la tua foto » la remplace (l'ancienne est effacée) ; « Rimuovi la
   foto » fait revenir l'initiale.

Seules les deux personnes de l'espace la voient : jamais la page d'invitation,
ni un autre couple, ni quelqu'un qui a quitté l'espace. Elle suit la personne si
elle change d'espace, et part avec son compte.

## 3. Mettre Noidue en ligne et sur les stores

Tout est expliqué pas à pas dans **[STORES.md](STORES.md)** : les comptes à créer
(Apple, Google Play, Expo, Google Cloud, Firebase, Vercel, Upstash, domaine),
leur prix, l'ordre conseillé, et **où va chaque clé**.

### Liens d'invitation qui ouvrent directement l'app

Le lien `noidue://invito/CODE` marche déjà. Pour que `https://noidue.app/invito/CODE`
ouvre l'app au lieu du site, il faudra ajouter `associatedDomains` (iOS) et
`intentFilters` (Android) une fois le domaine en ligne. En attendant, la page web
affiche le code et les liens vers les stores.

## 4. Limites connues de cette tranche

L'état des lieux complet et la suite sont dans
**[FEUILLE-DE-ROUTE.md](FEUILLE-DE-ROUTE.md)**.

- Le Chat viendra en V2 (votre décision du 19 décembre).
- **Expo Go** (l'app de test du store) ne suffit pas pour essayer Noidue sur un
  téléphone : la connexion Google y est absente et Apple n'y est pas acceptée
  par le serveur. Il faut une version de test installable (EAS, voir STORES.md)
  et le serveur en ligne.
- Les textes italiens (interface, 360 questions, jeux, défis, débuts de phrases,
  bulletin du dimanche, et le nom « A doppio filo ») doivent être relus par une
  personne de langue maternelle italienne.
- Hors ligne : une réponse ou une humeur est gardée sur le téléphone puis envoyée
  au retour du réseau. Il faut quand même être en ligne pour lire celle de
  l'autre, pour sceller sa moitié de phrase et pour faire une image. Un réglage
  changé hors ligne n'est pas gardé : l'app le dit.
- Une moitié de phrase écrite avec un autre alphabet ou des emoji se lit dans
  l'app, mais son image ne montre alors que le cœur.
- Les deux jeux de l'abonnement restent fermés jusqu'à la tranche 7.
- Le verrou protège l'ouverture de l'app, pas les notifications (leur texte ne
  contient jamais de réponse). L'aperçu du sélecteur d'apps est remplacé par une
  page crème, au mieux : une feuille laissée ouverte peut y rester visible, et
  Android peut prendre l'aperçu avant que la page crème n'apparaisse.

## 5. Commandes utiles

| Quoi | Commande |
|---|---|
| Tous les tests | `pnpm test` |
| Vérifier le code | `pnpm lint && pnpm typecheck` |
| Test de bout en bout à deux (serveur lancé avec `NOIDUE_DEV_LOGIN=1`) | `pnpm smoke:noidue` |
| Version web de l'app (pour essayer dans un navigateur) | `cd mobile && npx expo start --web` |
