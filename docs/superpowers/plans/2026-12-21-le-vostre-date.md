# « Le vostre date » et trois retouches — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dates du couple (anniversaire, compleanni, dates à eux, fêtes italiennes) avec comptes à rebours dans Noi et Oggi et rappel la veille ; trois retouches d'Inizio et de Domanda.

**Architecture:** une table `CoupleDate` et `User.birthday` côté serveur, portées par l'état du couple ; un module `couple-dates.ts` (écritures + rappel du cron) ; côté app, un module pur `lib/couple-dates.ts` qui calcule les lignes et les tuiles, une carte et deux feuilles dans Noi.

**Tech Stack:** Next.js 16 route handlers, Prisma 5, Vitest ; Expo SDK 58, TanStack Query, expo-store-review.

**Spec:** `docs/superpowers/specs/2026-12-21-noidue-le-vostre-date-design.md`

## Global Constraints

- Chaque route : `export const runtime = 'nodejs'` ; écritures par `coupleRoute` (connexion + CSRF).
- Textes de l'app en italien neutre, « à relire par un natif » ; aucun titre de date sur l'écran verrouillé.
- Avant chaque commit : `pnpm format && pnpm lint && pnpm typecheck && pnpm test` (et `pnpm --filter mobile test`).
- Aucun fichier protégé de CLAUDE.md modifié.

## Review Focus

1. 29 février : une date du 29/02 se fête le 28/02 les années non bissextiles (app et rappel).
2. Plusieurs événements le même jour (anniversaire le 14/02) : une seule notification, la plus importante.
3. Couple incomplet, fermé, ou « Avvisi » coupés : aucun rappel.
4. Une date d'un autre couple : 404, jamais modifiable ni visible.
5. Deux ajouts simultanés à 19 dates : jamais 21.

---

### Task 1: Serveur — modèle, écritures, état du couple, export, privacy

**Files:** Modify `frontend/prisma/schema.prisma`; Create migration `frontend/prisma/migrations/20261221160000_noidue_date_coppia/migration.sql`; Create `frontend/src/lib/server/noidue/couple-dates.ts`; Modify `couple.ts` (include + toState + `TOO_MANY_DATES`), `types.ts`, `account.ts` (export), `legal.ts`; Create routes `frontend/src/app/api/couple/dates/route.ts`, `frontend/src/app/api/couple/dates/[id]/route.ts`, `frontend/src/app/api/me/birthday/route.ts`; Tests `couple-dates.test.ts`, `frontend/src/app/api/couple/dates-routes.test.ts`.

**Interfaces (Produces):**
- `CoupleDateDTO { id: string; title: string; monthDay: string /* MM-DD */; year: number | null }`
- `CoupleState.dates: CoupleDateDTO[]`, `Partner.birthday: string | null` (me et partner)
- `addCoupleDate(userId, { title, date }, now?) → CoupleState`, `updateCoupleDate(userId, id, { title?, date? }, now?)`, `deleteCoupleDate(userId, id, now?)`, `setBirthday(userId, monthDay | null, now?)`
- `parseDateOfCouple(date: string, today: string) → { monthDay, year } | null` (`MM-DD` ou `YYYY-MM-DD`)
- `DATE_LIMITS = { dates: 20, title: 60 }`

- [ ] Tests : ajouter/modifier/supprimer ; « 30/02 », « 13-01 », année 1899 ou +11 refusés ; 02-29 sans année accepté ; titre vide ou > 60 refusé ; 21e date → `TOO_MANY_DATES` ; deux ajouts simultanés à 19 → 20 ; id d'un autre couple → `NOT_FOUND` ; espace fermé → `COUPLE_CLOSED` ; le partenaire voit dates et mon compleanno ; compleanno `MM-DD` seulement ; export : dates + mon compleanno, pas celui du partenaire ; suppression de compte : dates et compleanno partis.
- [ ] Routes : 401 sans connexion, 403 sans CSRF, 201/200 et l'état du couple, 404 autre couple, 400 entrée fausse.
- [ ] Implémentation, migration générée par `migrate_local.py diff`, tests verts.

### Task 2: Serveur — rappel la veille

**Files:** Modify `push.ts` (kinds `anniversary_tomorrow`, `birthday_tomorrow`, `date_tomorrow`, `valentine_tomorrow`, cible `noi`), `push-delivery.ts` (canal `coppia`), `couple-dates.ts` (`runDatesTick({ now }) → { dates: number }`), cron `couple-ritual/route.ts` ; Test `couple-dates-tick.test.ts`.

- [ ] Tests : anniversaire demain → les deux, « 2 anni » ; compleanno → seulement le partenaire ; date du couple → les deux, titre absent du texte ; 13/02 → San Valentino ; 14/02 + anniversaire → une seule (anniversaire) ; 09:59 et 12:00 → rien ; deuxième passage → rien de plus ; « Avvisi » coupés → rien pour cette personne ; couple incomplet ou fermé → rien ; 29/02 rappelé le 27/02 d'une année non bissextile ; date d'une année future → rien avant cette année.
- [ ] Implémentation, tests verts, commit serveur.

### Task 3: App — « Le vostre date »

**Files:** Create `mobile/src/lib/couple-dates.ts` (+ test), `mobile/src/components/noi-dates.tsx` ; Modify `api/types.ts`, `api/couple-hooks.ts`, `lib/countdown.ts` (+ test), `components/oggi.tsx` (icônes), `app/(tabs)/noi.tsx`, `push/routes.ts` (+ test), `lib/errors.it.ts`.

**Interfaces:** `FESTE`, `nextYearly(monthDay, today, firstYear?) → { date, days } | null`, `dateRows(state, today) → DateRow[]` (`kind: 'ANNIVERSARIO' | 'COMPLEANNO' | 'MIO_COMPLEANNO' | 'DATA' | 'FESTA'`), `dateInput(titleText, dateText, today)`, `birthdayInput(text)` ; `nearestCountdowns(state, today, n)` prend dates, compleanni et fêtes (≤ 30 jours).

- [ ] Tests purs (29/02, tri, fêtes à 30 jours, saisies « 14/02 » et « 14/02/2019 », messages d'erreur).
- [ ] Carte, feuilles, hooks ; notification touchée → Noi et état du couple rechargé.

### Task 4: App — trois retouches

**Files:** Modify `app/inizio/privacy.tsx` ; Create `lib/push-preview.ts` (+ test), `lib/review.ts` (+ test) ; Modify `app/(tabs)/domanda.tsx`, `package.json` (expo-store-review).

- [ ] `previewCopy(partnerName)` ; `sinceForStart(text, today)` ; `shouldAskReview({ flameDays, revealed, asked })`.
- [ ] Privacy : aperçu de notification, ligne « Insieme da » ; Domanda : demande d'avis une fois.

### Task 5: Audit et livraison

- [ ] Revue de code (xhigh) et revue de sécurité ; corrections.
- [ ] Tous les tests, serveur de test, essais en ligne, export du bundle et audit des secrets, deux APK, GUIDE et FEUILLE-DE-ROUTE, rapport.
