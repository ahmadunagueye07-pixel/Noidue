# Noidue — Tranche 1 (boucle du soir) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deux partenaires installent Noidue, se connectent, s'apparient, posent leur humeur, répondent à l'aveugle à la question du jour et voient les deux réponses s'ouvrir ensemble — avec flamme, série et notifications.

**Architecture:** Le serveur Next.js d'izikit (`frontend/`) reçoit un domaine « couple » (Prisma + routes `/api/couple/*`, `/api/mobile/auth/*`, 2 crons). Une app Expo (`mobile/`, second paquet pnpm) consomme ces routes en JSON avec un jeton Bearer. Le serveur seul applique la règle d'or.

**Tech Stack:** Next.js 16, Prisma 5, Postgres (Neon), jose, Vitest · Expo SDK (dernier stable), expo-router, TanStack Query, expo-secure-store, expo-local-authentication, expo-notifications, expo-haptics, react-native-svg, @expo-google-fonts.

**Spec:** `docs/superpowers/specs/2026-12-15-noidue-boucle-du-soir-design.md`

## Global Constraints

- Tous les textes visibles (écrans, push, erreurs) en **italien**, repris à l'identique des maquettes quand elles les fixent. Aucun anglais visible.
- Fichiers protégés d'izikit (liste de `CLAUDE.md`) : **aucune modification**, dispatcher d'outbox compris.
- Chaque route : `export const runtime = 'nodejs'`, `withRequestContext`, `verifyCsrf(req)` pour les mutations, `requireAuth(req.headers.get('authorization'))`.
- Erreurs API : `{ error: '<CODE_STABLE>' }` ; le mobile traduit le code en italien.
- Palette : crème `#FDF7EE`, fond maquette `#EDE3D5`, terracotta `#C4663B`, texte de bouton terracotta `#B05831`, bordeaux `#6E2434`, rose poudré `#E9C3C0`, sauge `#7E8F6E`, encre `#2B211E`, texte doux `#6B5E57`. Titres Cormorant Garamond, interface Nunito. Zones tactiles ≥ 44 pt.
- Humeurs : `SERENO, FELICE, STANCO, PIOVOSO, TEMPESTOSO` ; basses = `STANCO, PIOVOSO, TEMPESTOSO`.
- Fuseau par défaut `Europe/Rome`, heure du rituel `20:30`, relance `22:30`, aucun push « rituel » après `23:30`.
- Invitation : expire après 7 jours. Un utilisateur = au plus un couple.
- Avant chaque commit côté serveur : `pnpm format && pnpm lint && pnpm typecheck && pnpm test` verts.

## Review Focus

1. **Fuseau et minuit** : une réponse envoyée à 23:59 heure de Rome (22:59 UTC) appartient au jour de Rome, pas au jour UTC — test dans Task 2.
2. **Double tap / réseau qui revient** : le même `clientId` envoyé deux fois ne crée qu'une réponse ou humeur et ne bump pas deux fois la flamme — tests Task 6 et 7.
3. **Partenaire pas encore arrivé** : toute route du rituel renvoie `409 COUPLE_INCOMPLETE`, jamais 500 — test Task 5.
4. **Fuite par la notification** : le corps du push « ha risposto » ne contient jamais le texte de la réponse — test Task 8.
5. **Jeton expiré pendant une requête hors ligne** : la file hors ligne rafraîchit le jeton puis renvoie, sans perdre l'élément — test Task 10.

---

## File Structure

Serveur (`frontend/`):
- `prisma/schema.prisma` + `prisma/migrations/<ts>_noidue_couple/` — modèles du domaine.
- `content/questions.it.json`, `content/cieli.it.json` — contenu versionné.
- `src/lib/server/noidue/` — `day.ts` (dates du couple), `content.ts` (questions, ciels), `invite-code.ts`, `mobile-auth.ts` (vérif ID tokens + émission jetons), `couple.ts` (`requireCouple`), `ritual.ts` (question du jour, réponses, flamme/série), `mood.ts`, `push.ts` (file + envoi Expo), `types.ts` (contrat JSON).
- `src/app/api/mobile/auth/{apple,google,dev,refresh}/route.ts`
- `src/app/api/couple/route.ts`, `couple/invite/route.ts`, `couple/join/route.ts`, `couple/settings/route.ts`, `couple/projects/route.ts`, `couple/today/route.ts`, `couple/answers/route.ts`, `couple/mood/route.ts`, `couple/ti-penso/route.ts`, `me/push-token/route.ts`
- `src/app/api/cron/{couple-ritual,push-drain}/route.ts` + `vercel.json`
- `src/app/invito/[code]/page.tsx` — page de repli du lien WhatsApp.
- `scripts/noidue-two-partners.ts` — boucle de bout en bout.

Mobile (`mobile/`):
- `app/` (expo-router) : `_layout.tsx`, `index.tsx` (aiguillage), `inizio/{accedi,collega,progetti,privacy,benvenuti}.tsx`, `(tabs)/{_layout,oggi,domanda,chat,giochi,noi}.tsx`, `domanda/archivio.tsx`, `invito/[code].tsx`.
- `src/theme/` (couleurs, typo), `src/assets/` (monogramme, icônes SVG), `src/api/` (`client.ts`, `types.ts`, `hooks.ts`), `src/offline/queue.ts`, `src/lib/{sky.ts,dates.ts,errors.it.ts}`, `src/components/` (Card, Button, TabBar, MoodPicker, SealedVeil, Monogram…).

---

### Task 1: Modèle de données couple

**Files:**
- Modify: `frontend/prisma/schema.prisma`
- Create: `frontend/prisma/migrations/<timestamp>_noidue_couple/migration.sql` (via `prisma migrate dev --create-only` contre un Postgres local)
- Test: `frontend/src/lib/server/noidue/schema.test.ts`

**Interfaces:**
- Produces (Prisma): `User.firstName String?`, `User.pushToken String?`, `User.lockEnabled Boolean @default(true)`; `Couple { id, inviteCode @unique, inviteExpiresAt, startedAt?, timezone @default("Europe/Rome"), ritualTime @default("20:30"), trialEndsAt?, premiumUntil?, createdAt }`; `CoupleMember { id, coupleId, userId @unique, joinedAt }`; `LifeProject { id, coupleId, type, title, targetLabel?, firstStep?, createdAt }`; `DailyQuestion { id, coupleId, day String /*YYYY-MM-DD*/, questionId String, @@unique([coupleId, day]), @@unique([coupleId, questionId]) }`; `Answer { id, coupleId, day, userId, text, clientId @unique, sealedAt, @@unique([coupleId, day, userId]) }`; `Mood { id, coupleId, userId, day, value, clientId, updatedAt, @@unique([coupleId, userId, day]) }`; `DayRecord { coupleId, day, presentUserIds String[], answeredUserIds String[], @@id([coupleId, day]) }`; `PushJob { id, userId, kind, title, body, data Json, dedupeKey @unique, status @default("PENDING"), attempts Int @default(0), lastError?, scheduledAt @default(now()), sentAt? }`. Toutes les FK couple en `onDelete: Cascade`.

- [ ] **Step 1:** Installer Postgres local pour le dev (`apt-get install -y postgresql`, démarrer, créer base `noidue`), écrire `frontend/.env.local` avec `DATABASE_URL`/`DIRECT_URL` locaux et des secrets `openssl rand -base64 48`. Ne pas committer `.env.local`.
- [ ] **Step 2: Test qui échoue** — `schema.test.ts` lit `schema.prisma` et vérifie la présence des modèles `Couple`, `CoupleMember`, `DailyQuestion`, `Answer`, `Mood`, `DayRecord`, `PushJob`, `LifeProject` et des contraintes `@@unique([coupleId, day, userId])` et `userId String @unique` dans `CoupleMember`.
- [ ] **Step 3:** `pnpm --filter frontend exec vitest run src/lib/server/noidue/schema.test.ts` → FAIL.
- [ ] **Step 4:** Ajouter les modèles, `pnpm --filter frontend exec prisma migrate dev --name noidue_couple`.
- [ ] **Step 5:** Test → PASS ; `pnpm typecheck` vert.
- [ ] **Step 6: Commit** `feat(noidue): modèle de données couple`.

### Task 2: Jour du couple et contenu

**Files:**
- Create: `frontend/src/lib/server/noidue/day.ts`, `content.ts`, `frontend/content/questions.it.json`, `frontend/content/cieli.it.json`
- Test: `frontend/src/lib/server/noidue/day.test.ts`, `content.test.ts`

**Interfaces:**
- Produces:
  - `coupleDay(now: Date, timeZone: string): string` → `YYYY-MM-DD` local.
  - `localTime(now: Date, timeZone: string): string` → `HH:MM`.
  - `previousDay(day: string): string`.
  - `type Mood = 'SERENO'|'FELICE'|'STANCO'|'PIOVOSO'|'TEMPESTOSO'`; `LOW_MOODS: readonly Mood[]`.
  - `type Question = { id: string; numero: number; tema: string; registro: string; ordine: number; livello: number; testo: string; daRivedere: boolean }`.
  - `getQuestions(): Question[]` (trié par `ordine`), `getQuestion(id: string): Question | undefined`.
  - `combineSky(a: Mood, b: Mood): { testo: string; icona: string }` (ordre indifférent).

- [ ] **Step 1: Tests qui échouent**
```ts
expect(coupleDay(new Date('2026-12-15T22:59:00Z'), 'Europe/Rome')).toBe('2026-12-15'); // 23:59 Rome
expect(coupleDay(new Date('2026-12-15T23:01:00Z'), 'Europe/Rome')).toBe('2026-12-16');
expect(localTime(new Date('2026-07-01T18:30:00Z'), 'Europe/Rome')).toBe('20:30'); // heure d'été
expect(previousDay('2027-03-01')).toBe('2027-02-28');
expect(combineSky('STANCO','SERENO')).toEqual({ testo: 'Sereno, con qualche nuvola dolce', icona: 'cloud-sun' });
expect(combineSky('SERENO','STANCO')).toEqual(combineSky('STANCO','SERENO'));
// les 15 paires non ordonnées existent
expect(getQuestions()).toHaveLength(30);
expect(new Set(getQuestions().map(q => q.id)).size).toBe(30);
expect(getQuestions().every(q => q.daRivedere)).toBe(true);
```
- [ ] **Step 2:** Lancer → FAIL.
- [ ] **Step 3:** `day.ts` avec `Intl.DateTimeFormat('en-CA', { timeZone, ... })`. `cieli.it.json` = exactement les 15 entrées des maquettes :
  `FELICE|FELICE` Sole pieno, per tutti e due (sun) · `FELICE|PIOVOSO` Sole e pioggia leggera: arcobaleno in vista (rainbow) · `FELICE|SERENO` Sereno e luminoso: bella serata in vista (sun) · `FELICE|STANCO` Tanto sole e una nuvola stanca (cloud-sun) · `FELICE|TEMPESTOSO` Un temporale in pieno sole: passerà (cloud-lightning) · `PIOVOSO|PIOVOSO` Pioggia per tutti e due: tè caldo e poche parole (cloud-rain) · `PIOVOSO|SERENO` Piove col sole: arriva l'arcobaleno (rainbow) · `PIOVOSO|STANCO` Nuvole e pioggia: coperta e divano (cloud-rain) · `PIOVOSO|TEMPESTOSO` Pioggia e tuoni: restate vicini (cloud-lightning) · `SERENO|SERENO` Sereno per tutti e due (sun) · `SERENO|STANCO` Sereno, con qualche nuvola dolce (cloud-sun) · `SERENO|TEMPESTOSO` Un temporale e un po' di sereno (cloud-lightning) · `STANCO|STANCO` Nuvoloso: stasera si va piano e vicini (cloud) · `STANCO|TEMPESTOSO` Cielo pesante: stasera, tanta gentilezza (cloud-lightning) · `TEMPESTOSO|TEMPESTOSO` Tempesta in due: prima un abbraccio, poi le parole (cloud-lightning). Clé = deux valeurs triées alphabétiquement jointes par `|`.
  `questions.it.json` : 30 questions, `daRivedere: true`, les 7 premiers jours sans registre « Intimità » ni « Conflitti » (§12), incluant les exemples du cahier (« Se potessi rivivere un solo giorno insieme, quale sceglieresti? », « Quale tradizione della tua famiglia vorresti portare nella nostra? », « Se domani avessimo 1.000 € da spendere senza sensi di colpa, cosa ne faremmo? », « Qual è il ricordo più piccolo che ti fa ancora sorridere di noi? », « Se poteste svegliarvi domani nella vostra vita tra cinque anni, cosa vorreste vedere per prima cosa? »). Thèmes : Ricordi, Comunicazione, Futuro, Desideri, Famiglia, Quotidiano, Sogni.
- [ ] **Step 4:** Ajouter test : `getQuestions().slice(0,7).every(q => !['Intimità','Conflitti'].includes(q.registro))`. Lancer → PASS.
- [ ] **Step 5: Commit** `feat(noidue): jour du couple, questions et ciels`.

### Task 3: Connexion mobile (Apple, Google, test, refresh)

**Files:**
- Create: `frontend/src/lib/server/noidue/mobile-auth.ts`, routes `src/app/api/mobile/auth/{apple,google,dev,refresh}/route.ts`
- Test: `mobile-auth.test.ts`, `src/app/api/mobile/auth/*/route.test.ts`
- Modify: `.env.example` (section « Noidue mobile » : `APPLE_BUNDLE_ID`, `GOOGLE_MOBILE_CLIENT_IDS` (liste séparée par virgules), `NOIDUE_DEV_LOGIN`)

**Interfaces:**
- Produces:
  - `verifyIdToken(provider: 'apple'|'google', idToken: string, deps?: { jwks?: JWTVerifyGetKey }): Promise<{ sub: string; email: string; emailVerified: boolean; name?: string }>` — Apple : issuer `https://appleid.apple.com`, JWKS `https://appleid.apple.com/auth/keys`, audience `APPLE_BUNDLE_ID`. Google : issuers `accounts.google.com`/`https://accounts.google.com`, JWKS `https://www.googleapis.com/oauth2/v3/certs`, audience ∈ `GOOGLE_MOBILE_CLIENT_IDS`.
  - `signInMobile(identity, provider, firstName?): Promise<MobileSession>` — find `OAuthAccount(provider, providerAccountId=sub)` sinon user par e-mail (lien) sinon création (`emailVerifiedAt = now`) ; refuse `emailVerified === false` avec `EMAIL_NOT_VERIFIED`.
  - `type MobileSession = { accessToken: string; refreshToken: string; user: { id: string; firstName: string | null } }`.
  - Routes : `POST /api/mobile/auth/apple|google` body `{ idToken: string, firstName?: string }` → 200 `MobileSession` ; `POST /api/mobile/auth/refresh` body `{ refreshToken }` → 200 nouvelle paire (tokenVersion vérifié, `acquireRefreshLock`) ; `POST /api/mobile/auth/dev` body `{ firstName }` → 200 `MobileSession` pour `dev+<firstName>@noidue.test`, **404 si `NOIDUE_DEV_LOGIN !== '1'` ou `NODE_ENV === 'production'`**.
- Consumes: `createAccessToken`, `createRefreshToken`, `verifyRefreshToken` de `@/lib/server/auth`.

- [ ] **Step 1: Tests qui échouent** (JWKS local généré avec `generateKeyPair('RS256')` + `createLocalJWKSet`) :
  - jeton Apple valide → `{ sub, email }` ; mauvaise audience → rejet ; expiré → rejet.
  - Google `email_verified: false` → route 403 `{ error: 'EMAIL_NOT_VERIFIED' }`.
  - même `sub` deux fois → un seul `User` créé (prismaMock : 2ᵉ appel trouve l'`OAuthAccount`).
  - dev : `NOIDUE_DEV_LOGIN` absent → 404 ; `NODE_ENV=production` + `NOIDUE_DEV_LOGIN=1` → 404 ; sinon 200 avec `accessToken`.
  - refresh : jeton valide → 200 ; tokenVersion différent → 401 `INVALID_REFRESH`.
- [ ] **Step 2:** Lancer → FAIL.
- [ ] **Step 3:** Implémenter (jose `jwtVerify` + `createRemoteJWKSet`, injectable pour les tests).
- [ ] **Step 4:** Lancer → PASS, plus suite complète (tripwire runtime).
- [ ] **Step 5: Commit** `feat(noidue): connexion mobile Apple/Google par jeton`.

### Task 4: Profil et jeton push

**Files:**
- Create: `src/app/api/me/push-token/route.ts`, `src/app/api/me/profile/route.ts`
- Test: route tests

**Interfaces:**
- Produces: `PUT /api/me/push-token` `{ token: string }` (format `ExponentPushToken[...]`, sinon 400 `INVALID_PUSH_TOKEN`) → 204 ; `PATCH /api/me/profile` `{ firstName?: string (1–40), lockEnabled?: boolean }` → 200 `{ firstName, lockEnabled }`.

- [ ] **Step 1:** Tests : token invalide → 400 ; valide → `user.update` appelé avec `pushToken` ; firstName vide → 400 `INVALID_INPUT`.
- [ ] **Step 2:** FAIL → **Step 3:** implémenter (zod) → **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(noidue): profil et jeton push`.

### Task 5: Couple — création, invitation, appariement, réglages, projets

**Files:**
- Create: `noidue/invite-code.ts`, `noidue/couple.ts`, `noidue/types.ts`, routes `couple/route.ts`, `couple/invite/route.ts`, `couple/join/route.ts`, `couple/settings/route.ts`, `couple/projects/route.ts`, `src/app/invito/[code]/page.tsx`
- Test: `invite-code.test.ts`, `couple.test.ts`, route tests

**Interfaces:**
- Produces:
  - `makeInviteCode(initial: string, rand?: () => number): { stored: string; display: string }` — 6 caractères en majuscules : initiale du créateur + 1 lettre Crockford aléatoire + 3 chiffres + 1 caractère Crockford aléatoire (ex. stocké `GM214K`, affiché `G&M-214K`). Les 6 cases de saisie de la maquette correspondent aux 6 caractères stockés. Unicité garantie par réessai sur P2002.
  - `normalizeInviteCode(input: string): string` — retire `&`, `-`, espaces ; majuscules.
  - `requireCouple(req): Promise<{ userId: string; couple: Couple; partnerId: string } | NextResponse>` — 404 `NO_COUPLE`, 409 `COUPLE_INCOMPLETE`.
  - `type CoupleState = { id: string; status: 'WAITING'|'COMPLETE'; inviteCode: string; inviteDisplay: string; inviteUrl: string; inviteExpired: boolean; me: Partner; partner: Partner | null; ritualTime: string; timezone: string; startedAt: string | null; projects: LifeProjectDTO[] }`, `Partner = { id: string; firstName: string | null }`.
  - `POST /api/couple` → crée le couple de l'appelant s'il n'en a pas (idempotent : renvoie l'existant) → 200 `CoupleState`. `GET /api/couple` → `CoupleState` ou 404 `NO_COUPLE`.
  - `POST /api/couple/invite` → régénère un code + 7 jours (couple WAITING seulement).
  - `POST /api/couple/join` `{ code }` → 200 `CoupleState` ; erreurs `INVITE_NOT_FOUND` (404), `INVITE_EXPIRED` (410), `COUPLE_FULL` (409), `ALREADY_IN_COUPLE` (409), `OWN_INVITE` (400). Transaction `Serializable` ; met `startedAt = coupleDay(now)` à la complétion.
  - `PATCH /api/couple/settings` `{ ritualTime?: 'HH:MM', timezone?: IANA }`.
  - `PUT /api/couple/projects` `{ projects: { type, title, targetLabel?, firstStep? }[] }` → remplace la liste (Passo 3 ; « Altro » exige `title`).
  - `inviteUrl = ${APP_URL}/invito/${stored}` ; la page `/invito/[code]` tente `noidue://invito/<code>` et affiche « Scarica Noidue » avec liens stores (URL en env `NOIDUE_IOS_URL`, `NOIDUE_ANDROID_URL`).

- [ ] **Step 1: Tests qui échouent**
  - `normalizeInviteCode('g&m-214k')` → `'GM214K'`.
  - join : code d'un couple déjà COMPLETE → 409 `COUPLE_FULL` et la réponse ne contient pas les prénoms de ce couple.
  - join : son propre code → 400 `OWN_INVITE` ; expiré → 410 ; appelant déjà COMPLETE ailleurs → 409 `ALREADY_IN_COUPLE`.
  - join : appelant en couple WAITING (il avait créé le sien) → son couple vide est supprimé, il rejoint l'autre.
  - `requireCouple` sur couple WAITING → 409 `COUPLE_INCOMPLETE`.
  - settings : `ritualTime: '25:00'` → 400 `INVALID_INPUT`.
- [ ] **Step 2:** FAIL → **Step 3:** implémenter → **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(noidue): couple, invitation et appariement`.

### Task 6: Question du jour, réponses scellées, archive

**Files:**
- Create: `noidue/ritual.ts`, routes `couple/today/route.ts`, `couple/answers/route.ts`
- Test: `ritual.test.ts`, route tests (dont `golden-rule.test.ts`)

**Interfaces:**
- Consumes: `requireCouple`, `coupleDay`, `getQuestions`, `getQuestion`, `combineSky`, Task 7 `getMoodBlock` et `getFlame` (Task 7 livre `today` complet ; ici `mood` et `flame` valent `null` tant que Task 7 n'est pas faite).
- Produces:
  - `getOrAssignQuestion(tx, couple, day): Promise<Question>` — 1ʳᵉ question par `ordine` non encore dans `DailyQuestion` du couple ; si toutes posées, recommence au début (fin de catalogue).
  - `sealAnswer(input: { couple, userId, partnerId, day, text, clientId }): Promise<{ answer: Answer; revealed: boolean; created: boolean }>` — idempotent sur `clientId` ; `ALREADY_SEALED` si une autre réponse existe ce jour ; enregistre présence et réponse dans `DayRecord` ; enfile push `partner_answered` (Task 8) si nouvelle.
  - `type TodayDTO = { day: string; phase: 'MORNING'|'EVENING'; question: { numero: number; tema: string; testo: string }; mine: { text: string; sealedAt: string } | null; partner: { firstName: string|null; hasAnswered: boolean; text?: string }; mood: MoodBlock | null; flame: FlameDTO | null; couple: { daysTogether: number } }` — `phase = EVENING` si `localTime >= ritualTime`. **`partner.text` présent seulement si `mine !== null && partner.hasAnswered`.**
  - `GET /api/couple/today` → `TodayDTO`. `POST /api/couple/answers` `{ text (1..5000 après trim), clientId (uuid) }` → 201 `TodayDTO` (200 si rejoué). `GET /api/couple/answers?tema=&cursor=` → `{ items: { day, numero, tema, testo, mine?: string, partner?: string }[], nextCursor }` — les deux textes seulement pour les jours où les deux ont répondu ; sinon `mine` seul et `partner` absent.

- [ ] **Step 1: Tests qui échouent**
  - golden rule : Marco a répondu « SEGRETO-MARCO », Giulia non → `JSON.stringify(todayGiulia)` ne contient pas `SEGRETO-MARCO`, `partner.hasAnswered === true`, aucune clé `text`, ni longueur.
  - après le scellage de Giulia → les deux textes présents pour l'un comme pour l'autre.
  - archive : jour où un seul a répondu → l'autre ne voit pas ce texte.
  - deux POST même `clientId` → 2ᵉ renvoie 200, `answer.create` appelé une fois.
  - POST avec autre `clientId` le même jour → 409 `ALREADY_SEALED`.
  - texte `'   '` → 400 `INVALID_INPUT`.
  - jamais la même `questionId` deux jours de suite pour un couple (31ᵉ jour recommence au n°1).
  - couple incomplet → 409 `COUPLE_INCOMPLETE`.
- [ ] **Step 2:** FAIL → **Step 3:** implémenter (transaction, unique `[coupleId, day]` gère la course de deux premières lectures : sur P2002 relire) → **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(noidue): question du jour et réponses scellées`.

### Task 7: Météo du couple, flamme, série, Ti penso

**Files:**
- Create: `noidue/mood.ts`, `noidue/flame.ts`, routes `couple/mood/route.ts`, `couple/ti-penso/route.ts`
- Modify: `couple/today/route.ts` (remplit `mood` et `flame`)
- Test: `mood.test.ts`, `flame.test.ts`, route tests

**Interfaces:**
- Produces:
  - `setMood({ couple, userId, partnerId, day, value, clientId })` — upsert ; même `clientId` rejoué = no-op ; marque présence dans `DayRecord` ; enfile push `partner_mood` avec `dedupeKey = mood:<coupleId>:<userId>:<YYYY-MM-DD>:<heure>` (regroupement < 1 h).
  - `type MoodBlock = { mine: Mood | null; partner: Mood | null; sky: { testo: string; icona: string } | null; partnerLow: boolean; week: { day: string; label: 'LUN'|'MAR'|'MER'|'GIO'|'VEN'|'SAB'|'DOM'; sky: { icona: string } | null; isToday: boolean }[] }` (semaine lundi→dimanche contenant aujourd'hui).
  - `computeFlame(records: { day: string; presentUserIds: string[]; answeredUserIds: string[] }[], today: string, memberIds: [string,string]): FlameDTO` avec `FlameDTO = { days: number; streak: number; todayDone: boolean; atRisk: boolean }` — `days` = jours consécutifs (en remontant depuis aujourd'hui si fait, sinon depuis hier) où les deux sont présents ; `streak` idem avec « les deux ont répondu » ; `atRisk` = `!todayDone` (le cron décide de l'heure).
  - `POST /api/couple/mood` `{ value: Mood, clientId }` → 200 `MoodBlock`. `POST /api/couple/ti-penso` → 204, enfile push `ti_penso` (max 1 par minute par expéditeur, sinon 429 `TOO_FAST`).

- [ ] **Step 1: Tests qui échouent**
  - `computeFlame` : présence les deux sur 15→12 déc, today=15 fait → `days 4` ; today=16 pas fait → `days 4, atRisk true` ; trou le 13 → `days 2`.
  - un seul présent un jour → ce jour casse la flamme.
  - `streak` ne compte que les jours où les deux ont répondu.
  - mood : Giulia SERENO + Marco STANCO → `sky.testo === 'Sereno, con qualche nuvola dolce'`, `partnerLow === true` côté Giulia.
  - partenaire sans humeur → `sky === null`.
  - semaine : 7 éléments, `LUN` en premier, un seul `isToday`.
- [ ] **Step 2:** FAIL → **Step 3:** implémenter → **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(noidue): météo, flamme, série et Ti penso`.

### Task 8: Notifications push et crons

**Files:**
- Create: `noidue/push.ts`, routes `cron/couple-ritual/route.ts`, `cron/push-drain/route.ts`
- Modify: `frontend/vercel.json` (`/api/cron/couple-ritual` `*/5 * * * *`, `/api/cron/push-drain` `*/1 * * * *`), tripwire de l'inventaire des crons dans `src/lib/server/observability/*shape.test.ts` si elle liste les routes
- Test: `push.test.ts`, cron route tests

**Interfaces:**
- Produces:
  - `enqueuePush(tx, { userId, kind: PushKind, dedupeKey, data? })` — ignore P2002 (déjà en file). `PushKind = 'ritual'|'partner_answered'|'reminder'|'flame_risk'|'partner_mood'|'ti_penso'`. Le titre et le corps sont fixés par `PUSH_COPY` (ci-dessous), jamais à partir d'un texte utilisateur sauf le prénom.
  - `drainPushJobs(deps: { prisma; fetch?: typeof fetch; now?: () => Date; limit?: number }): Promise<{ sent; failed; dead }>` — POST `https://exp.host/--/api/v2/push/send` par lots de 100 ; 5 essais max puis DEAD ; utilisateur sans `pushToken` → SENT sans envoi ; `DeviceNotRegistered` → efface `pushToken`.
  - `runRitualTick(deps: { prisma; now: Date }): Promise<{ ritual: number; reminder: number }>` — pour chaque couple COMPLETE : si `localTime >= ritualTime` et `< 23:30` → `ritual` aux deux (`dedupeKey ritual:<couple>:<day>:<user>`) ; si `>= 22:30` et `< 23:30` → au(x) partenaire(s) qui n'ont pas répondu, **un seul** push `reminder` combinant relance et flamme en danger (`reminder:<couple>:<day>:<user>`).
  - `PUSH_COPY` (italien) : ritual « La domanda di stasera è qui » / « Rispondete insieme, a occhi chiusi. » · partner_answered « {nome} ha risposto » / « La sua risposta è sigillata. Tocca a te. » · reminder « {nome} ti aspetta » / « La domanda di stasera è ancora aperta. La fiamma vi aspetta. » · partner_mood « {nome} ha aggiornato il meteo di noi » / « Guarda il vostro cielo di stasera. » · ti_penso « {nome} ti pensa » / « ♥ ». Libellés à faire relire par le natif.
  - Chaque route d'écriture (Tasks 6 et 7) appelle `drainPushJobs({ prisma, limit: 10 })` après commit, erreurs journalisées et ignorées ; le cron `push-drain` rattrape le reste.

- [ ] **Step 1: Tests qui échouent**
  - partner_answered : le JSON envoyé à `fetch` ne contient pas le texte de la réponse.
  - tick à 20:29 Rome → 0 ritual ; 20:31 → 2 ; second tick 20:36 → 0 (dédoublonné).
  - tick 22:31 : Giulia a répondu, Marco non → 1 reminder à Marco ; 23:31 → 0.
  - couple à `ritualTime 21:15` en `Europe/Rome` → rien à 21:00, envoi à 21:16.
  - drain : réponse Expo `DeviceNotRegistered` → `pushToken` remis à null, job SENT.
  - cron sans `Authorization: Bearer CRON_SECRET` → 401.
- [ ] **Step 2:** FAIL → **Step 3:** implémenter (cron sous `withLease` comme `outbox-drain`) → **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(noidue): notifications push du rituel`.

### Task 9: Boucle de bout en bout (serveur réel)

**Files:**
- Create: `frontend/scripts/noidue-two-partners.ts`; Modify: `frontend/package.json` (`"smoke:noidue": "tsx --env-file-if-exists=.env.local scripts/noidue-two-partners.ts"`), racine `package.json` (relais `smoke:noidue`)

- [ ] **Step 1:** Script contre `APP_URL` (défaut `http://localhost:3000`) : login dev Giulia & Marco → Giulia `POST /api/couple` → Marco `POST /api/couple/join` avec le code → humeurs SERENO/STANCO → `GET today` montre le ciel → Marco répond « SEGRETO-MARCO » → `GET today` Giulia ne contient pas `SEGRETO-MARCO` → Giulia répond → les deux voient les deux textes → `flame.days === 1` → mesure le temps entre le scellage de Giulia et la lecture de Marco (< 5000 ms). Sort en code ≠ 0 à la moindre assertion fausse, affiche `OK` sinon.
- [ ] **Step 2:** `NOIDUE_DEV_LOGIN=1 pnpm dev` (arrière-plan) puis `pnpm smoke:noidue` → `OK`.
- [ ] **Step 3:** `pnpm format && pnpm lint && pnpm typecheck && pnpm test` verts.
- [ ] **Step 4: Commit** `test(noidue): boucle complète à deux partenaires`.

### Task 10: Socle de l'app mobile

**Files:**
- Create: `mobile/` (via `pnpm create expo-app mobile --template blank-typescript`, puis expo-router), `pnpm-workspace.yaml` (+ `'mobile'`), `mobile/app.json` (nom `Noidue`, slug `noidue`, scheme `noidue`, `ios.bundleIdentifier` / `android.package` `app.noidue`, `usesAppleSignIn: true`, icône + splash depuis l'artefact, splash fond `#FDF7EE`), `mobile/src/theme/{colors.ts,type.ts}`, `mobile/src/assets/` (monogramme PNG + icônes SVG utilisées), `mobile/src/api/{client.ts,types.ts}`, `mobile/src/offline/queue.ts`, `mobile/src/lib/errors.it.ts`, `mobile/vitest.config.ts`
- Test: `mobile/src/api/client.test.ts`, `mobile/src/offline/queue.test.ts`, `mobile/src/lib/errors.it.test.ts`

**Interfaces:**
- Consumes: contrat JSON Tasks 3–7 (recopié dans `mobile/src/api/types.ts`).
- Produces:
  - `createApi(deps: { baseUrl: string; storage: TokenStorage; fetch?: typeof fetch }): Api` — ajoute `Authorization: Bearer`, `x-csrf-token: mobile`, sur 401 appelle une seule fois `/api/mobile/auth/refresh` (verrou partagé) puis rejoue ; jette `ApiError { code: string; status: number }` ; `code = 'OFFLINE'` sur erreur réseau. `TokenStorage = { get(): Promise<Tokens|null>; set(t: Tokens): Promise<void>; clear(): Promise<void> }` (impl. `expo-secure-store`).
  - `createOfflineQueue(deps: { store: KeyValue; send: (item: QueueItem) => Promise<void> }): { enqueue(item): Promise<void>; flush(): Promise<{ sent: number; left: number }>; pending(): Promise<QueueItem[]> }` — `QueueItem = { clientId: string; kind: 'answer'|'mood'; body: unknown; createdAt: string }` ; garde l'élément si `OFFLINE` ou 5xx ; le retire sur succès **ou** sur 409 `ALREADY_SEALED` / 4xx définitif.
  - `messageFor(code: string): string` — italien ; défaut « Qualcosa non è andato. Riprova tra un attimo. ». Inclut au moins : `OFFLINE` « Connessione assente. Non abbiamo perso nulla: riprova tra un attimo. », `INVITE_NOT_FOUND` « Questo codice non ci risulta. Controllatelo insieme, oppure chiedi un nuovo invito. », `INVITE_EXPIRED` « L'invito è scaduto », `COUPLE_FULL` « Questo spazio è già al completo ».
  - Thème : constantes de Global Constraints ; polices chargées via `@expo-google-fonts/cormorant-garamond` (500, 600, 700, 500 italic, 600 italic) et `@expo-google-fonts/nunito` (400, 600, 700, 800).

- [ ] **Step 1: Tests qui échouent**
  - client : 401 puis refresh OK → requête rejouée une fois ; deux 401 simultanés → un seul refresh.
  - client : refresh 401 → `storage.clear()` et `ApiError('SESSION_EXPIRED')`.
  - queue : `send` jette `OFFLINE` → `left === 1` ; puis succès → `left === 0`, même `clientId`.
  - queue : 401 pendant `flush` (via client mocké qui rafraîchit) → l'élément part après refresh, pas perdu.
  - queue : 409 `ALREADY_SEALED` → retiré.
  - `messageFor('XYZ')` → texte par défaut ; aucun message ne contient de mot anglais de la liste `['error','failed','network','token']`.
- [ ] **Step 2:** FAIL → **Step 3:** implémenter → **Step 4:** PASS ; `pnpm --filter mobile exec tsc --noEmit` vert ; `pnpm --filter mobile exec expo export --platform web` réussit.
- [ ] **Step 5: Commit** `feat(mobile): socle Expo, thème Noidue, client API et file hors ligne`.

### Task 11: Inizio (4 passi)

**Files:**
- Create: `mobile/app/index.tsx`, `mobile/app/inizio/{_layout,accedi,collega,codice,progetti,privacy,benvenuti}.tsx`, `mobile/app/invito/[code].tsx`, composants `Monogram`, `Arch`, `PrimaryButton`, `SocialButton`, `StepHeader` (« Passo N di 4 » + barre dorée), `CodeCard`, `CodeInput` (6 cases, `&` affiché automatiquement)
- Test: `mobile/src/lib/routing.test.ts`

**Interfaces:**
- Produces: `nextRoute(state: { session: boolean; couple: CoupleState | null; onboardingDone: boolean }): string` → `/inizio/accedi` | `/inizio/collega` | `/inizio/progetti` | `/(tabs)/oggi`.
- Comportement (maquette Inizio, textes à l'identique) :
  - Accedi : arche + monogramme, « Noidue », « Noi due, una storia », « Il vostro spazio, solo per voi due. », boutons « Continua con Google » / « Continua con Apple » même poids (Apple seulement sur iOS), « Un attimo… » pendant l'appel, ligne Termini/Informativa privacy. En build de dev uniquement : bouton discret « Accesso di prova » (prénom) → `/api/mobile/auth/dev`. Apple : `expo-apple-authentication` ; Google : `@react-native-google-signin/google-signin` (nécessite build de dev ; absent d'Expo Go → bouton masqué si module indisponible).
  - Collega : « Collega il tuo partner », carte code, « Copia », « Invita su WhatsApp » (feuille d'aperçu avec message pré-rempli et prénom du partenaire « Come si chiama? », puis `Linking.openURL('whatsapp://send?text=...')`, repli `https://wa.me/?text=`), « Ho già un codice » → écran code. Attente « In attesa di {partner}… » avec « Reinvia l'invito » ; interroge `GET /api/couple` toutes les 4 s ; couple COMPLETE → « Giulia e Marco, siete collegati. ».
  - États erreur avec textes des maquettes (code non trouvé, invitation expirée, espace complet), jamais d'écran technique.
  - Progetti : 7 choix (Matrimonio, Viaggio, Casa, Bebè, Studi, Nuova vita, Altro), accordéon « Come lo chiamate? » (Altro) / « Quando? » / « Primo passo », « Continua » désactivé (opacité 40 %) avec ligne du champ manquant, « Lo facciamo dopo ».
  - Privacy : trois promesses, interrupteur « Blocco con Face ID » activé par défaut, heure du rituel modifiable (20:30), résumé « Il vostro inizio », « Iniziamo » → `PATCH /api/me/profile`, `PATCH /api/couple/settings`, demande de permission push + `PUT /api/me/push-token` → Benvenuti → Oggi.
  - Lien `noidue://invito/<code>` : stocke le code, après connexion → join automatique.

- [ ] **Step 1:** Test `nextRoute` (4 cas ci-dessus) → FAIL → implémenter → PASS.
- [ ] **Step 2:** Construire les écrans.
- [ ] **Step 3:** Vérifier en web (`expo start --web` + Playwright, 390×844) : capture de chaque passo, comparée côte à côte aux images `assets/dossier/inizio-*.jpg` de l'artefact ; corriger les écarts visibles (espacements, tailles, couleurs).
- [ ] **Step 4: Commit** `feat(mobile): Inizio en 4 passi`.

### Task 12: Oggi

**Files:**
- Create: `mobile/app/(tabs)/_layout.tsx` (barre 5 onglets, icônes maquette : sun-horizon / feather / chat-circle / puzzle-piece / infinity, actif terracotta + point), `mobile/app/(tabs)/oggi.tsx`, composants `MeteoCard`, `MoodPicker`, `FlameCard`, `QuestionCard`, `RitualCard`, `GentleActions`, `WeekStrip`, `TiPensoButton`; `mobile/src/api/hooks.ts` (`useToday`, `useSetMood`, `useTiPenso`); `mobile/src/lib/dates.ts`
- Test: `mobile/src/lib/dates.test.ts`

**Interfaces:**
- Consumes: `TodayDTO`, `MoodBlock`, `FlameDTO`, file hors ligne (humeur).
- Produces: `formatItalianDate(day: string): string` → `'Sabato 12 dicembre'` ; `greeting(localHour: number): 'Buongiorno'|'Buon pomeriggio'|'Buonasera'` (≥ 18 h Buonasera, ≥ 13 h Buon pomeriggio).
- Comportement : ordre des blocs de la maquette ; carte Meteo (arche avec icône du ciel, « Giulia: Sereno · Marco: Stanco ») ; toucher → `MoodPicker` « Come stai, oggi? » ; si `partnerLow` → « Un piccolo gesto per {partner} » avec trois gestes (« Scrivetevi » désactivé jusqu'à la tranche Chat → envoie un Ti penso, « Un gioco dolce » → onglet Giochi, « Una domanda dolce » → carte « Per Marco, da fargli a voce o da mandargli. » « Un'altra ») ; rien n'est envoyé sans toucher. Flamme « Fiamma di oggi · N giorni insieme » + pastilles G/M + « Ci siete tutti e due ». Carte question : matin « Arriva stasera, alle 20:30. », soir texte de la question + « Rispondete insieme → ». « Il vostro momento » + « Inizia il rituale » → humeur (si absente) puis Domanda. Premier jour : « Benvenuti nel vostro spazio. Stasera alle 20:30 arriva la vostra prima domanda. ». Hors ligne : bandeau « Connessione assente · Il meteo e la fiamma si aggiornano appena torna la rete. » + « Riprova ». Squelettes animés au chargement. Ti penso reçu (push au premier plan) → `Haptics.notificationAsync(Success)` + cœur animé.

- [ ] **Step 1:** Tests `formatItalianDate('2026-12-12') === 'Sabato 12 dicembre'`, `greeting(20) === 'Buonasera'` → FAIL → implémenter → PASS.
- [ ] **Step 2:** Construire l'écran et la barre d'onglets ; Chat, Giochi, Noi = écran sobre « In arrivo, presto. » avec monogramme.
- [ ] **Step 3:** Vérif web contre `oggi-1..4.jpg` (soir, matin, premier jour, humeur basse) ; corriger.
- [ ] **Step 4: Commit** `feat(mobile): écran Oggi`.

### Task 13: Domanda et archive

**Files:**
- Create: `mobile/app/(tabs)/domanda.tsx`, `mobile/app/domanda/archivio.tsx`, composants `QuestionHero`, `AnswerBox`, `SealedVeil` (hauteur fixe, flou + cadenas, indépendant du texte), `RevealedAnswers` (fondu 400 ms), `ArchiveItem`; hooks `useSealAnswer`, `useArchive`
- Test: `mobile/src/components/SealedVeil.test.tsx` (react-test-renderer ou rendu pur)

**Interfaces:**
- Consumes: `TodayDTO`, `POST /api/couple/answers`, `GET /api/couple/answers`, file hors ligne (réponse), brouillon local AsyncStorage par jour.
- Comportement (textes maquette) : en-tête « Domanda del giorno » / « N° 128 · Tema: Futuro » ; question en Cormorant ; « La tua risposta… », « Non c'è una risposta giusta. C'è la vostra. », bouton « Salva la mia risposta » (désactivé si vide), « Una volta salvata, resta sigillata. » ; confirmation avant envoi ; après scellage : « La tua risposta · Sigillata » ; partenaire : voile + « La sua risposta è sigillata » / « 1 di 2 risposte » ; attente → interrogation toutes les 3 s tant que l'écran est visible ; révélation « Ora potete leggervi » + deux réponses (pastille terracotta Giulia, bordeaux Marco) + « Ti penso » + « Parlatene in Chat » (désactivé, « presto ») + « Fiamma mantenuta · N giorni » en sauge. Hors ligne : « Connessione assente · La tua risposta resta salvata sul telefono e parte da sola. ». Archive : « Le vostre risposte passate », filtres par thème, « Nessuna domanda di questo tema, per ora. » + « Mostra tutte », lecture seule.

- [ ] **Step 1:** Test : `SealedVeil` rendu pour `hasAnswered: true` a la même hauteur quel que soit l'état et ne reçoit aucune prop texte → FAIL → implémenter → PASS.
- [ ] **Step 2:** Construire l'écran et l'archive.
- [ ] **Step 3:** Vérif web contre `domanda-1..4.jpg` (à répondre, attente, révélée, archive) ; corriger.
- [ ] **Step 4: Commit** `feat(mobile): Domanda, réponses scellées et archive`.

### Task 14: Verrou, notifications, liens d'invitation — et guide

**Files:**
- Create: `mobile/src/lock/LockGate.tsx`, `mobile/src/push/register.ts`, `mobile/src/push/handlers.ts`, `mobile/GUIDE.md` (français, pour le porteur de projet)
- Modify: `mobile/app/_layout.tsx`

**Interfaces:**
- Produces: `LockGate` — si `lockEnabled` et matériel biométrique disponible : à l'ouverture et au retour après > 30 s en arrière-plan, écran crème avec monogramme et « Sblocca Noidue » (`LocalAuthentication.authenticateAsync({ promptMessage: 'Sblocca Noidue' })`). Notifications : toucher `ritual`/`partner_answered`/`reminder` → Domanda ; `partner_mood`/`ti_penso` → Oggi ; réception au premier plan de `partner_answered` → invalide `useToday`.
- `GUIDE.md` : comment tester sur deux téléphones (Expo Go ou build de développement EAS), créer les comptes Neon/Vercel, variables à remplir, connexion de test, ce qui manque pour Apple/Google, et les limites connues de la tranche.

- [ ] **Step 1:** Implémenter ; test pur `shouldLock(lastBackgroundAt, now, enabled)` (30 s) → PASS.
- [ ] **Step 2:** Lancer `pnpm smoke:noidue` (serveur) + `expo export --platform web` (mobile) + suite de tests complète → verts.
- [ ] **Step 3: Commit** `feat(mobile): verrou Face ID, notifications et guide`.
