# Noidue — guide du porteur de projet

Ce guide explique, sans jargon, comment essayer Noidue sur deux téléphones,
comment le mettre en ligne, et ce qu'il reste à faire avant les stores.

## 1. Ce qui est construit (la « boucle du soir »)

- **Inizio** : connexion (Apple, Google, ou accès de test), création de l'espace
  du couple, invitation par code ou par WhatsApp, projets de vie, confidentialité,
  écran « Benvenuti ».
- **Oggi** : salutation, météo de nous (humeurs), flamme, carte de la question,
  « Ti penso » et petits gestes doux.
- **Domanda** : la question du soir, la réponse **scellée**, le voile tant que
  l'autre n'a pas répondu, la révélation simultanée, puis l'archive par thème.
- **Verrou Face ID / empreinte** (si activé dans Confidentialità) : à l'ouverture
  et au retour après plus de 30 secondes.
- **Notifications** : la question du soir, « X a répondu », rappel, humeur,
  « Ti penso » (petit cœur animé + vibration quand l'app est ouverte).
  Toucher une notification ouvre le bon écran.
- Chat, Giochi et Noi affichent « In arrivo, presto. » (prochaine tranche).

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

> L'accès de test n'existe **que** sur votre ordinateur : il est coupé
> automatiquement sur le serveur en ligne, par sécurité.

Limites d'Expo Go : la connexion Apple, Face ID et les notifications push ne
marchent pleinement que dans un **build de développement** (étape 4).

## 3. Mettre le serveur en ligne (Neon + Vercel)

1. **Neon** (base de données) : votre projet existe déjà. Copiez la chaîne de
   connexion dans `DATABASE_URL`.
2. **Vercel** : importez le dépôt GitHub `Noidue`, dossier racine `frontend`.
3. Variables à remplir dans Vercel (Settings → Environment Variables) :

| Variable | À quoi ça sert |
|---|---|
| `DATABASE_URL` | Base Neon |
| `JWT_SECRET` | Signature des sessions (valeur longue et aléatoire) |
| `CRON_SECRET` | Protège les tâches planifiées (valeur aléatoire) |
| `APP_URL` | Adresse publique, ex. `https://noidue.app` (sert aux liens d'invitation) |
| `APPLE_BUNDLE_ID` | `app.noidue` |
| `GOOGLE_MOBILE_CLIENT_IDS` | Les identifiants Google iOS / Android / Web, séparés par des virgules |
| `NOIDUE_IOS_URL`, `NOIDUE_ANDROID_URL` | Liens vers l'app dans les stores (page d'invitation) |

4. Tâches planifiées : `couple-ritual` (toutes les 5 min) et `push-drain`
   (chaque minute) sont déclarées dans `frontend/vercel.json`.
   **Attention :** le plan gratuit de Vercel n'autorise qu'une exécution par jour.
   Il faut le plan Pro, ou un service externe gratuit (ex. cron-job.org) qui
   appelle ces deux adresses avec l'en-tête `Authorization: Bearer <CRON_SECRET>`.

## 4. Construire l'app (build de développement puis stores)

1. Créez un compte **Expo** et installez EAS :
   ```bash
   npm install -g eas-cli
   ```
2. Dans `mobile/` :
   ```bash
   eas init
   ```
   Cette commande ajoute le `projectId` nécessaire aux notifications.
3. Mettez l'adresse du serveur en ligne dans le build :
   `EXPO_PUBLIC_API_URL=https://votre-domaine` (dans `eas.json` ou les variables EAS).
4. Build de développement (Apple, Face ID et notifications fonctionnent) :
   ```bash
   eas build --profile development --platform ios
   ```
   (même chose avec `--platform android`)

## 5. Ce qu'il manque pour Apple et Google

- **Apple Developer Program** (99 $/an) : obligatoire pour la connexion Apple,
  les notifications iOS et l'App Store. Activez « Sign in with Apple » pour
  l'identifiant `app.noidue`.
- **Google Cloud Console** : créez 3 identifiants OAuth (iOS, Android, Web) et
  mettez-les dans `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`,
  `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
  (app) et dans `GOOGLE_MOBILE_CLIENT_IDS` (serveur).
- **Google Play Console** (25 $ une fois) pour publier sur Android.
- **Liens d'invitation qui ouvrent directement l'app** : le lien `noidue://invito/CODE`
  marche déjà. Pour que `https://votre-domaine/invito/CODE` ouvre l'app
  au lieu du site, il faut un domaine à vous, puis ajouter `associatedDomains` (iOS)
  et `intentFilters` (Android) dans `app.json`. En attendant, la page web
  affiche le code et les liens vers les stores.

## 6. Limites connues de cette tranche

- Chat, Giochi et Noi ne sont pas encore construits.
- Les textes italiens doivent être relus par une personne de langue maternelle
  italienne.
- La banque de questions doit être complétée (objectif : 360).
- Hors ligne : une réponse ou une humeur est gardée sur le téléphone puis envoyée
  au retour du réseau. Il faut quand même être en ligne pour lire celle de l'autre.
- Le verrou Face ID protège l'ouverture de l'app, pas les notifications
  (leur texte ne contient jamais de réponse).

## 7. Commandes utiles

| Quoi | Commande |
|---|---|
| Tous les tests | `pnpm test` |
| Vérifier le code | `pnpm lint && pnpm typecheck` |
| Test de bout en bout à deux (serveur lancé avec `NOIDUE_DEV_LOGIN=1`) | `pnpm smoke:noidue` |
| Version web de l'app (pour essayer dans un navigateur) | `cd mobile && npx expo start --web` |
