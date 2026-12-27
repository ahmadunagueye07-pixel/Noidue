# Administration (tranche 8) — plan de construction

> **Exécution :** dans cette session, tâche par tâche, test d'abord
> (superpowers:executing-plans, superpowers:test-driven-development).

**But :** un espace web privé où le porteur suit les couples, les pannes et les
abonnements, en français et en italien, sans jamais voir le contenu d'un couple.

**Architecture :** pages Next.js rendues par le serveur dans `/admin/*`, qui
lisent une couche réservée au serveur (`lib/server/noidue/admin/`) et passent
par des fonctions de vue pures (`lib/admin/`) ; écritures en JSON sous
`/api/console/*`. Une porte à part (Google + adresse déclarée + code à 6
chiffres), une session en base.

**Outils :** Next.js 16.5, React 19.2, Prisma 5.22, jose, arctic, `node:crypto`,
Vitest, `uqr` (seul ajout).

**Design :** `docs/superpowers/specs/2026-12-27-administration-design.md`

## Contraintes globales

- Fichiers protégés de `CLAUDE.md` intouchés, `instrumentation.ts` compris.
- `export const runtime = 'nodejs'` dans chaque route ; écritures : `verifyCsrf`
  + même origine + `logAdminAction`.
- Aucun texte écrit par un couple, aucun prénom, aucune adresse, aucun
  identifiant de couple dans les tables, les pages ou les journaux de
  l'administration.
- Ce qui n'est pas mesuré s'affiche `—` avec la raison ; jamais un chiffre
  d'exemple de la maquette.
- Prix : 7,99 € et 39,99 €. Palette et mesures de la maquette 09. Zones à
  toucher de 44 px, pas de défilement de côté à 360 px, mouvement réduit
  respecté.
- Français avec « vous », italien avec « tu », sans genre pour la personne.
- Huit tâches programmées, pas une de plus. Migration additive.
- Toute variable `NOIDUE_*` nouvelle est décrite dans `.env.example`.

## À surveiller (entrées que personne ne dessine)

1. **Aucun couple encore** : tableau de bord et supervision s'affichent, avec
   des « — », sans division par zéro (T2, T5).
2. **Deux codes à 6 chiffres envoyés en même temps**, ou le même code deux
   fois : un seul passe, cinq essais au plus, même en parallèle (T1).
3. **La base tombe pendant qu'on note une panne** : la requête garde sa propre
   réponse, l'e-mail part si Resend est branché (T3).
4. **Page laissée ouverte 31 minutes** : elle retourne à la connexion, et une
   écriture envoyée après reçoit 401 (T1, T6).
5. **Changement d'heure et minuit à Rome** : un jour du couple n'est ni compté
   deux fois ni sauté (T2) ; « à l'heure » reste juste la nuit du changement
   d'heure (T3).

---

### T1 — La porte (serveur)

**Fichiers :** `prisma/schema.prisma` et
`prisma/migrations/20261227200000_noidue_administration/migration.sql` ;
`lib/server/noidue/admin/{totp,entry,session,google,route}.ts` et leurs tests ;
`app/api/console/{session,session/test,session/verify,session/touch,google/start,google/callback,view}/route.ts` ;
`lib/server/noidue/account.ts` (effacer l'accès d'un compte anonymisé) ;
`test-utils/noidue-db.ts`, `lib/server/noidue/env-doc.test.ts`, `.env.example`.

**Produit :**
- `totp.ts` : `newSecret()`, `totpAt(secret, step)`, `stepOf(date)`,
  `matchingStep(secret, code, now)` → pas ou `null`, `otpauthUrl(secret, label)`.
- `entry.ts` : `testDoor(env)` → `{kind:'off'|'open'}|{kind:'code',code}`,
  `isAdminEmail(email, env)`, `TEST_ADMIN_EMAIL`, `stageOf(env, view?)` →
  `{ stage, server, switchable, otherUrl }`.
- `session.ts` : `openSession(userId)`, `readSession(token, now)` →
  `AdminSessionView | null` (`{ id, userId, email, verified, needsSetup }`),
  `setupSecret(sessionId)`, `verifyCode(session, code, now)` →
  `{ ok, token } | { ok:false, reason:'WRONG'|'LOCKED' }`, `touch`, `close`,
  `currentAdmin()` (mis en cache par requête), `requireAdmin()` (redirige).
- `route.ts` : `adminRoute(handler, { step? })`, `AdminError(code, status)`,
  `audit(req, admin, action, target?, metadata?)`.

**Tests :** vecteurs du RFC 6238 ; tolérance ±1 pas et pas ±2 ; un code ne sert
qu'une fois ; 20 essais en parallèle = 5 comptés puis `LOCKED`, et l'essai juste
est refusé pendant le quart d'heure ; nouveau jeton à chaque pas, l'ancien ne
vaut plus ; 30 minutes sans geste, 12 heures au plus ; adresse retirée,
`tokenVersion`, compte suspendu ; secret chiffré en base ; deux sessions qui
s'inscrivent ensemble : une seule clé gardée ; remise à zéro par date ; code
d'administration refusé en production, trop court, ou égal à celui de l'app ;
Google : état faux, adresse non vérifiée, adresse non déclarée (aucun compte
créé), nonce faux ; écriture sans en-tête ou d'une autre origine : 403 ; sans
session : 401 ; première étape seulement : 401 ; compte effacé dans l'app :
session, clé et appareils effacés.

- [x] Migration, tests rouges, code, tests verts, commit
  `feat(admin): porte de l'administration en deux étapes`

### T2 — Les compteurs et le tableau de bord (serveur)

**Fichiers :** `lib/server/noidue/admin/{counters,dashboard}.ts` + tests ;
`app/api/cron/couple-ritual/route.ts` (relevé) et son test.

**Produit :** `bump(name, n?, at?)`, `takeSnapshots(now)`, `sumBetween`,
`dashboardData(stage, now)` → `DashboardData` (nombres et `null`).

**Tests :** aucun couple ; un couple relié, un en attente, un fermé, un effacé
(le passé ne bouge pas) ; un seul présent = actif mais pas de flamme ; jour
complété ; réponse hors ligne arrivée deux jours après ; jour figé au quatrième
jour ; relevé deux fois = mêmes chiffres ; projet créé avant, le lendemain, deux
jours après ; rétention ; passage à minuit et changement d'heure ; compte de
l'administration exclu des utilisateurs.

- [x] Tests rouges, code, tests verts, commit
  `feat(admin): compteurs anonymes et tableau de bord`

### T3 — Les alertes et la supervision (serveur)

**Fichiers :** `lib/server/noidue/admin/{alerts,watch,heartbeat,supervision,notify,web-push}.ts`
+ tests ; `couple-route.ts`, `mobile-auth.ts`, `mobile-auth-route.ts`,
`push-delivery.ts`, `push.ts` (heure prévue), les routes `me/profile`,
`me/push-token`, `me/sign-out`, `invite/[code]`, `mobile/auth/{dev,refresh}`,
les deux tâches ; `app/api/app/health/route.ts` (sessions et plantages) ;
`app/api/console/{alerts/[id],notify,notify/test,notify/device}/route.ts`.

**Produit :** `noteAlert(kind, detail, opts)` (ne lève jamais), `resolveAlert`,
`listAlerts`, `watched(req, fn)`, `beat(name)`, `supervisionData(stage, now)`,
`notifyAdmins()`, `sendWebPush(device, payload)`.

**Tests :** même panne 37 fois = une alerte, compte 37 ; traitée puis revenue =
nouvelle alerte ; empreintes effacées au traitement ; une adresse avec un
identifiant devient un modèle de route ; le message d'une erreur n'est jamais
gardé ; base en panne : la réponse de la route ne change pas ; 503 des médias
compté ; clés de Google injoignables = 503 et alerte, jeton faux = 401 sans
alerte ; notification du soir : heure prévue, couple relié après l'heure,
changement d'heure ; niveaux d'envoi ; une seule fois par alerte ; vecteur du
RFC 8291 ; adresse d'appareil hors des services connus refusée ; rapport de
l'app : bornes, texte libre refusé, compte jamais gardé.

- [x] Tests rouges, code, tests verts, commit
  `feat(admin): alertes, supervision et avertissement du porteur`

### T4 — Coupons et codes Premium bêta (serveur)

**Fichiers :** `lib/admin/coupon-rules.ts`,
`lib/server/noidue/admin/{coupons,premium-codes,subscriptions}.ts` + tests ;
`app/api/console/{coupons,coupons/[code],codes,codes/[code]}/route.ts` ;
`app/api/couple/premium-code/route.ts` ; `join-limit.ts` (compteur d'essais).

**Produit :** `createCoupon`, `updateCoupon`, `createCodes`, `toggleCode`,
`redeemCode(userId, code, now)` → `{ premiumUntil }`,
`subscriptionsData(stage, now)`.

**Tests :** bornes du code (3, 4, 16, 17), minuscules, doublon, pourcentage 4 /
5 / 90 / 91 / 12,5 ; modification sans toucher à la date ; coupon refusé en bêta,
code refusé en production ; code utilisé, désactivé, dépassé, inconnu ; deux
partenaires tapent le même code en même temps : un seul usage, Premium ajouté
une fois ; Premium déjà actif : les mois s'ajoutent ; 31 août + 6 mois ;
11e essai refusé.

- [x] Tests rouges, code, tests verts, commit
  `feat(admin): coupons et codes Premium bêta`

### T5 — Textes et vues (fonctions pures)

**Fichiers :** `lib/admin/{texts,format,dashboard-view,subscriptions-view,supervision-view,alert-texts}.ts`
+ tests.

**Produit :** `T.fr` / `T.it` (mêmes clés), `dashboardView(data, lang)`,
`subscriptionsView(data, lang)`, `supervisionView(data, lang)`,
`alertText(alert, lang)`.

**Tests :** mêmes clés dans les deux langues ; singuliers et pluriels ; « 8 sur
10 » / « 8 su 10 » ; premier jour ; jour 14 et après ; seuils atteint / pas
encore / en attente ; « — » et sa raison pour chaque chiffre absent ; aucun
chiffre d'exemple de la maquette ; heure de Rome.

- [x] Tests rouges, code, tests verts, commit avec T6

### T6 — Les pages

**Fichiers :** `src/proxy.ts` (CSP, en-têtes) ; `app/admin/` : `layout.tsx`,
`admin.css`, `connexion/`, `verification/`, `(espace)/` (`layout`, `page`,
`loading`, `error`, `abonnements/`, `supervision/`), `sw.js/route.ts`, `_ui/*` ;
`public/noidue/` (icône).

**Vérification (navigateur, 1440×900 et 390×844, français et italien) :** les 15
états comparés à la maquette, clavier seul, lecteur d'écran (rôles et noms),
360 px sans défilement de côté, mouvement réduit, console sans erreur, CSP sans
violation, session expirée pendant la lecture.

- [x] Pages, essais du navigateur, commit `feat(admin): pages de l'administration`

### T7 — L'app

**Fichiers :** `mobile/src/lib/salute.ts` + test (sessions et arrêts brusques),
branché dans `app/_layout.tsx` ; `api/client.ts` (en-tête `x-noidue-app`) ;
`components/giochi.tsx` (« Hai un codice? »), hook, messages d'erreur, types.

**Tests :** arrêt en plein écran = un plantage, fermeture normale = aucun,
envoi raté = rien de perdu ni compté deux fois ; code bon, faux, déjà utilisé,
scaduto, hors ligne.

- [x] Tests rouges, code, tests verts, essais du navigateur, commit
  `feat(app): code Premium et santé de l'app`

### T8 — Audit et livraison

- [x] Relecture du code (xhigh), revue de sécurité, corrections
- [x] Suites complètes, format, lint, types, construction
- [ ] Serveur d'essai : variables, migration, mise à jour, essais en ligne
- [ ] Deux versions Android ; page de confidentialité ; `GUIDE.md`,
      `STORES.md`, `FEUILLE-DE-ROUTE.md`, `RAPPORT-AUDIT.md`
- [ ] Envoi, contrôle GitHub, rapport au porteur
