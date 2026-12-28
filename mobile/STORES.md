# Noidue — mettre l'app sur l'App Store et le Play Store

Ce guide liste les comptes à créer, leur prix, et **où va chaque clé**.
Le code est déjà prêt à les recevoir : il reste à remplir les cases, dans l'ordre.

> **Quand l'utiliser :** à la fin de la [feuille de route](FEUILLE-DE-ROUTE.md),
> une fois la V1 terminée et auditée. Une seule exception : les comptes Apple
> Developer et Google Play peuvent être créés dès maintenant, car leur
> vérification prend plusieurs jours.

> **Sécurité :** ne collez jamais une clé ou un mot de passe dans la conversation
> avec Claude. Quand il faut un jeton, Claude ouvre un **formulaire sécurisé** :
> la valeur va directement au bon endroit, sans passer par la conversation.

## 1. Les comptes et leur prix

| Service | À quoi il sert | Prix | Délai |
|---|---|---|---|
| **Apple Developer Program** | Publier sur l'App Store, connexion Apple, notifications iPhone | 99 $ par an | incertain : Apple ne s'engage sur aucun délai, et certains attendent des semaines |
| **Google Play Console** | Publier sur le Play Store | 25 $ une seule fois | environ 3 jours ouvrés (vérification d'identité, selon Google) |
| **Expo (EAS)** | Construire l'app dans le cloud et l'envoyer aux stores | gratuit pour commencer | immédiat |
| **Google Cloud** | Le bouton « Continua con Google » | gratuit | immédiat |
| **Firebase** | Les notifications sur Android | gratuit | immédiat |
| **Vercel** | Héberger le serveur de Noidue | **Pro : 20 $ par mois** | immédiat |
| **Neon** | La base de données (déjà créée) | gratuit pour commencer | — |
| **Upstash** | Limiter les abus (essais de codes d'invitation) | gratuit pour commencer | **plus tard**, quand il y aura du trafic |
| **Domaine `noidue.app`** | Adresse du serveur, pages légales, liens d'invitation | environ 15 $ par an | immédiat |

**À lancer tout de suite :** Apple et Google Play, car leur vérification prend du
temps.

**Pourquoi Vercel Pro :** le plan gratuit est réservé aux projets non commerciaux
et refuse les tâches qui tournent plus d'une fois par jour. Or Noidue prépare la
question du soir toutes les 5 minutes et envoie les notifications chaque minute.

## 2. L'ordre conseillé

1. Acheter le domaine `noidue.app` (chez un registrar, ou directement sur Vercel).
2. Mettre le serveur en ligne : étape 3.
3. Créer le compte Expo : étape 4.
4. Créer les identifiants Google : étape 5.
5. Configurer Firebase pour les notifications Android : étape 6.
6. Remplir les variables de l'app sur Expo : étape 7.
7. Construire l'app et l'envoyer aux stores : étape 8.

## 3. Le serveur en ligne (Vercel)

1. Sur vercel.com : **Add New → Project**, importez le dépôt GitHub `Noidue`,
   avec **Root Directory** = `frontend`.
2. Dans **Settings → Environment Variables**, ajoutez :

| Variable | Valeur | D'où elle vient |
|---|---|---|
| `DATABASE_URL` | `postgresql://…-pooler…` | Neon → **Connect** (connexion « pooled ») |
| `DIRECT_URL` | la même adresse sans `-pooler` | Neon → **Connect** (connexion directe) |
| `JWT_SECRET` | longue valeur aléatoire | Claude peut la générer |
| `CRON_SECRET` | longue valeur aléatoire | Claude peut la générer |
| `APP_URL` | `https://noidue.app` | votre domaine |
| `APPLE_BUNDLE_ID` | `app.noidue` | toujours cette valeur |
| `GOOGLE_MOBILE_CLIENT_IDS` | `identifiant-web,identifiant-ios` | étape 5 |
| `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN` | **à laisser vides pour l'instant** : Noidue marche sans | plus tard : [feuille de route, § 7](FEUILLE-DE-ROUTE.md) |
| `NOIDUE_IOS_URL` et `NOIDUE_ANDROID_URL` | liens des fiches dans les stores | après la publication |
| `NOIDUE_DATA_KEY` | clé aléatoire (32 octets en base64) | Claude peut la générer ; **ne plus jamais la changer** ensuite |
| `NOIDUE_STORAGE_ENDPOINT`, `NOIDUE_STORAGE_REGION`, `NOIDUE_STORAGE_BUCKET`, `NOIDUE_STORAGE_ACCESS_KEY_ID`, `NOIDUE_STORAGE_SECRET_ACCESS_KEY` | l'adresse, la région, le nom et les deux clés d'un espace de fichiers **privé** | Neon → **Storage**, sur la branche de la vraie base ; sans elles, l'app marche mais sans photos ni souvenirs |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | identifiant d'équipe, identifiant de clé, contenu du fichier `.p8` | Apple Developer → **Keys → +** → cochez « Sign in with Apple » (App ID `app.noidue`) → téléchargez le `.p8` (une seule fois possible) |
| `LEGAL_NAME`, `LEGAL_EMAIL`, `LEGAL_ADDRESS` | votre nom ou votre société, l'e-mail de contact « vie privée », l'adresse postale | vous ; affichés dans les pages légales |

**Pour votre administration** (`https://noidue.app/admin`, voir
[GUIDE.md](GUIDE.md) § 3) :

| Variable | Valeur | D'où elle vient |
|---|---|---|
| `NOIDUE_ADMIN_EMAILS` | votre adresse Google (plusieurs : séparées par des virgules) | vous ; aucune autre adresse n'entre |
| `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` | l'identifiant **Web** et son code secret | étape 5 |
| `NOIDUE_START_DAY` | le premier jour de la bêta, ex. `2027-01-18` | vous ; l'administration compte « jour X sur 14 » depuis ce jour |
| `RESEND_API_KEY` et `EMAIL_FROM` | facultatif : pour recevoir les alertes aussi par e-mail | resend.com, avec votre domaine |

Elle a aussi besoin de `NOIDUE_DATA_KEY` et de `APP_URL`, déjà dans le premier
tableau. Entrez dès que ces réglages sont en place, pour choisir votre clé à 6
chiffres : c'est la première personne entrée avec votre compte qui la choisit.

Ne mettez **jamais** `NOIDUE_DEV_LOGIN`, `NOIDUE_DEV_LOGIN_CODE` ni
`NOIDUE_ADMIN_TEST_CODE` dans les variables **Production** : ce sont les accès de
test. Le serveur les refuse de toute façon en production. Ils n'ont leur place que
sur le serveur de test (variables « Preview », voir [GUIDE.md](GUIDE.md)).

Les clés Apple servent à la suppression de compte : Apple exige qu'on révoque
l'accès « Se connecter avec Apple » quand quelqu'un supprime son compte.

3. Dans **Settings → Domains**, ajoutez `noidue.app`.
4. La base de production doit recevoir les tables une première fois, puis à
   chaque nouvelle version : c'est la commande `pnpm db:migrate:deploy`, lancée
   avec l'adresse de production. Claude peut s'en charger.

## 4. Expo (la construction de l'app)

1. Créez un compte sur expo.dev.
2. Créez un **jeton d'accès** : expo.dev → votre avatar →
   **Account settings → Access tokens → Create token**.
3. Dites à Claude « jeton Expo prêt » : il vous ouvre le formulaire sécurisé, et
   vous y collez le jeton. Avec ce jeton, Claude peut, depuis ici :
   - créer le projet Noidue sur Expo et enregistrer son numéro dans l'app
     (les notifications en ont besoin) ;
   - remplir les variables de l'étape 7 ;
   - lancer les builds et suivre leur avancement.

## 5. Google : le bouton « Continua con Google »

Sur console.cloud.google.com, créez un projet **Noidue**, puis :

1. **Google Auth Platform → Branding** : nom « Noidue », e-mail d'assistance,
   liens vers la politique de confidentialité (`https://noidue.app/privacy`) et
   les conditions (`https://noidue.app/termini`), domaine autorisé `noidue.app`.
2. **Audience** : choisissez « Externe », puis **Publier l'application**.
   Sinon, seuls les comptes de test peuvent se connecter.
3. **Clients → Créer un client**, trois fois :

| Type de client | Ce qu'on vous demande | Où va l'identifiant obtenu |
|---|---|---|
| **Application Web** | un nom, par exemple « Noidue serveur » | `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (Expo) **et** `GOOGLE_MOBILE_CLIENT_IDS` (Vercel) |
| **iOS** | ID du bundle : `app.noidue` | `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (Expo) **et** `GOOGLE_MOBILE_CLIENT_IDS` (Vercel) |
| **Android** | nom du package : `app.noidue`, plus l'**empreinte SHA-1** | nulle part : Google reconnaît l'app grâce à l'empreinte |

- Un identifiant ressemble à `123456-abcdef.apps.googleusercontent.com`.
  Ce n'est pas un secret.
- **Pour entrer dans votre administration** : dans le client **Application Web**,
  ajoutez aux « URI de redirection autorisés »
  `https://noidue.app/api/console/google/callback`. Son identifiant va aussi dans
  `GOOGLE_CLIENT_ID`, et son **code secret** dans `GOOGLE_CLIENT_SECRET` (Vercel).
  Le code secret, lui, ne se partage pas.
- **L'empreinte SHA-1** s'affiche après le premier build Android, sur expo.dev →
  projet Noidue → **Credentials → Android**.
- Quand l'app est sur le Play Store, Google la signe avec sa propre clé. Créez
  alors un **2e client Android** avec l'empreinte de Google Play : Play Console →
  **Intégrité de l'application → Signature de l'application**.

## 6. Firebase : les notifications sur Android

1. Sur console.firebase.google.com : **Ajouter un projet**, et choisissez le
   projet Google Cloud **Noidue** de l'étape 5. Google Analytics n'est pas utile.
2. **Ajouter une application → Android**, nom du package `app.noidue`.
   Téléchargez le fichier **`google-services.json`**.
3. Sur expo.dev → projet Noidue → **Environment variables → Add variable** :
   - nom : `GOOGLE_SERVICES_JSON` ;
   - type : **File** (envoyez le fichier) ;
   - visibilité : **Secret** ;
   - cochez les trois environnements.
4. Dans Firebase → **Paramètres du projet → Comptes de service → Générer une
   nouvelle clé privée** : vous obtenez un fichier `.json`. Envoyez-le sur
   expo.dev → projet Noidue → **Credentials → Android → app.noidue →
   FCM V1 service account key → Upload**. Ce fichier est secret : ne le donnez à
   personne d'autre.

Sur iPhone, il n'y a rien à faire ici : la clé des notifications Apple est créée
automatiquement au premier build iOS (étape 8).

## 7. Les variables de l'app (sur expo.dev)

expo.dev → projet Noidue → **Environment variables**. Pour chaque variable,
cochez **development**, **preview** et **production**.

| Variable | Valeur | Visibilité |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | `https://noidue.app` (l'adresse du serveur) | Plain text |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | l'identifiant Web (étape 5) | Plain text |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | l'identifiant iOS (étape 5) | Plain text |
| `GOOGLE_SERVICES_JSON` | le fichier de l'étape 6 | Secret |

Les trois premières valeurs sont publiques : elles finissent dans l'app.
Avec le jeton Expo, Claude peut remplir ce tableau pour vous.

## 8. Construire l'app et l'envoyer aux stores

Les commandes se lancent depuis le dossier `mobile` du projet, sur votre
ordinateur (Node.js est déjà installé si vous avez suivi le GUIDE).
Connectez-vous d'abord à Expo :

```bash
cd mobile
```

```bash
npx eas-cli@latest login
```

### iPhone (App Store)

La toute première fois, Apple vous demande votre identifiant Apple et un code
reçu sur votre iPhone :

```bash
npx eas-cli@latest build --platform ios --profile production
```

Répondez **oui** quand on vous propose de créer les certificats et de configurer
les notifications push. Ensuite :

```bash
npx eas-cli@latest submit --platform ios --latest
```

- L'app arrive dans **TestFlight**. Installez l'app TestFlight sur votre iPhone,
  testez Noidue à deux, puis cliquez sur **Soumettre pour vérification** dans
  App Store Connect.
- Si le nom « Noidue » est déjà pris sur l'App Store, choisissez par exemple
  « Noidue – Rituale di coppia ».
- Les fois suivantes, Claude peut lancer les builds depuis ici.

### Android (Play Store)

```bash
npx eas-cli@latest build --platform android --profile production
```

- Le premier fichier (`.aab`) s'envoie **à la main** dans la Play Console :
  **Tester → Tests internes → Créer une version**.
- Pour un compte personnel créé après le 13 novembre 2023, Google exige un **test
  fermé avec au moins 12 testeurs pendant 14 jours de suite** avant d'autoriser
  la publication ([sa règle](https://support.google.com/googleplay/android-developer/answer/14151465)).
  Une personne qui part avant la fin ne compte plus : prévoyez-en 15. Ensuite,
  Google répond en général en 7 jours ou moins. Il peut demander de continuer le
  test si l'app n'a pas vraiment servi.
- Pour essayer sur un téléphone Android sans passer par le store, utilisez
  `--profile preview` : vous obtenez un fichier `.apk` à installer directement.
  Ce profil lit les variables EAS de l'environnement « preview »
  (`EXPO_PUBLIC_API_URL` vers le serveur de test, `EXPO_PUBLIC_DEV_LOGIN=1`) :
  l'app se connecte avec le **codice di prova** (voir [GUIDE.md](GUIDE.md)).
  La clé de signature Android est gardée par Expo.

Le projet Expo est `@ahmaduna39/noidue` : `owner` et `extra.eas.projectId` sont
écrits dans `app.json`.

## 9. Avant de soumettre quoi que ce soit

**Les pages légales** sont servies par le serveur : `https://noidue.app/privacy`
(Informativa sulla privacy) et `https://noidue.app/termini` (Termini di
servizio). L'app y renvoie depuis l'écran de connexion et depuis Impostazioni ;
les deux stores demandent l'adresse de la première. Avant la soumission :

- remplissez `LEGAL_NAME`, `LEGAL_EMAIL` et `LEGAL_ADDRESS` (sinon les pages
  affichent « [titolare da indicare] ») ;
- **faites relire les deux textes par un juriste** (fichier
  `frontend/src/lib/server/noidue/legal.ts`) : c'est un brouillon sérieux,
  pas un avis juridique ;
- la politique promet que les copies de sauvegarde de la base disparaissent
  en 30 jours et les journaux techniques en 90 jours : dans les paramètres du
  projet Neon, gardez la fenêtre de restauration à 30 jours au plus, et la
  conservation des journaux (Vercel, suivi des erreurs) à 90 jours au plus.

**La page pour supprimer son compte sans l'app.** Google demande aussi une adresse
web où l'on peut demander la suppression de son compte sans rouvrir l'app
([sa règle](https://support.google.com/googleplay/android-developer/answer/13327111)).
Elle n'existe pas encore : à faire avant la soumission (tranche 9). Dans l'app,
c'est fait : Impostazioni → « Elimina il mio account ».

**Les questionnaires de confidentialité.** Les réponses, d'après ce que l'app
envoie vraiment aujourd'hui. À revoir avec l'abonnement (tranche 7) : l'achat
s'ajoutera (« Purchase history » des deux côtés). Le juriste peut les relire en même
temps que la page de confidentialité.

*Google Play → Sécurité des données
([la page d'aide](https://support.google.com/googleplay/android-developer/answer/10787469)).*
Données collectées : oui. Partagées : non (nos hébergeurs travaillent pour nous, et
Google ne compte pas cela comme un partage). Chiffrées pendant l'envoi : oui.
Suppression possible : oui.

| À cocher | Ce que c'est dans Noidue | Obligatoire ? | Pourquoi |
|---|---|---|---|
| Name | le prénom | oui | compte, fonctionnement |
| Email address | l'adresse du compte Google ou Apple | oui | compte |
| User IDs | l'identifiant du compte | oui | compte |
| Other info | l'anniversaire (jour et mois) | au choix | fonctionnement |
| Health info | le cycle, seulement si la personne le partage | au choix | fonctionnement |
| Photos, Videos | photo de profil, photo du jour, souvenirs | au choix | fonctionnement |
| Other user-generated content | réponses, météo, jeux, projets, dates, ville, notes du jardin | oui | fonctionnement |
| App interactions | combien de fois l'app s'ouvre | oui | statistiques, sans compte |
| Crash logs | les arrêts brusques : versions, nom technique de l'erreur | oui | statistiques, sans compte |
| Device or other IDs | le code qui envoie les notifications à ce téléphone | au choix | fonctionnement |

*App Store → App Privacy
([les définitions d'Apple](https://developer.apple.com/app-store/app-privacy-details/)).*
Suivi publicitaire (« tracking ») : non.

| À cocher | Ce que c'est dans Noidue | Lié à la personne ? | Pourquoi |
|---|---|---|---|
| Name, Email Address | le prénom, l'adresse du compte | oui | App Functionality |
| Health | le cycle, seulement si la personne le partage | oui | App Functionality |
| Photos or Videos | photo de profil, photo du jour, souvenirs | oui | App Functionality |
| Gameplay Content | les réponses et les dessins des jeux | oui | App Functionality |
| Other User Content | réponses du soir, météo, projets, dates, ville, notes du jardin | oui | App Functionality |
| User ID | l'identifiant du compte | oui | App Functionality |
| Device ID | le code qui envoie les notifications à ce téléphone | oui | App Functionality |
| Product Interaction | combien de fois l'app s'ouvre | non | Analytics |
| Crash Data | les arrêts brusques : versions, nom technique de l'erreur | non | Analytics |

À ne pas cocher : la position (l'app ne la demande jamais, et l'efface des photos et
des vidéos), les contacts, la publicité.

Rien ne part sur les stores tant que la V1 du cahier des charges n'est pas
terminée, testée et auditée. L'état des lieux, les tranches restantes et ce que
les stores exigent encore (suppression de compte, pages légales, accès de
démonstration…) sont dans **[FEUILLE-DE-ROUTE.md](FEUILLE-DE-ROUTE.md)**.

## 10. Qui fait quoi

| Vous seul | Claude, avec votre accord |
|---|---|
| Créer et payer les comptes (Apple, Google Play, Vercel, domaine) | Créer le projet Expo, remplir les variables, lancer les builds |
| Les vérifications d'identité | Générer les secrets du serveur |
| Le premier build iPhone (code Apple sur votre téléphone) | Configurer Vercel, avec un jeton Vercel donné par le formulaire sécurisé |
| Le premier envoi Android dans la Play Console | Préparer les textes des fiches des stores |
