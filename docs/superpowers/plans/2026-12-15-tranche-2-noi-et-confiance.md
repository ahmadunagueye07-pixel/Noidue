# Tranche 2 « Noi et confiance » — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Noi tab, the Impostazioni screen, account and couple lifecycle (leave, delete, export), detailed life projects with countdowns, the cycle-sharing setting, the lock screen with a 4-digit backup code, the invited partner's missing states, and the Italian legal pages.

**Architecture:** The server (`frontend/`, Next.js route handlers + Prisma) gets one migration and five focused modules under `src/lib/server/noidue/` (projects, ritual-time, account, cycle, apple-revoke). The app (`mobile/`, Expo Router) gets pure, tested helpers under `src/lib/`, then screens that only render and call hooks. Every rule lives in a pure function or a server module with a test; screens hold no business rule.

**Tech Stack:** Next.js 16 route handlers, Prisma 5 + Postgres, Vitest; Expo SDK 58, expo-router, TanStack Query 5, expo-secure-store, expo-crypto, expo-local-authentication, expo-sharing + expo-file-system (new).

**Spec:** the design artefact (mockups 02 Marco, 03 Oggi, 07 Noi, 08 Impostazioni; extracted in the session scratchpad) and the cahier des charges §6, §7, §10, §11 (#19–#23, #27) and §15. Roadmap: `mobile/FEUILLE-DE-ROUTE.md` §4 « Tranche 2 ».

## Global Constraints

- Every route: `export const runtime = 'nodejs'`; mutating routes call `verifyCsrf` (mobile sends `x-csrf-token: mobile`); errors are `{ error: 'CODE' }` mapped by `coupleRoute`.
- Golden rule: a partner's answer text never leaves the server before the caller sealed their own answer for that day — this includes the export.
- Protected izikit files stay untouched (auth.ts, crypto.ts, logger.ts, redis.ts, rate-limit-store.ts, middleware/*, request-context.ts, api.ts, oauth/google.ts…). Using their exports is fine.
- UI copy is Italian, gender-neutral (we do not know genders), and marked « à relire par un natif » in the docs. Mockup wording is kept where it is neutral.
- Amounts are integer cents; display Italian style `2.400 €`.
- Dates are `YYYY-MM-DD` strings in the couple's time zone (`coupleDay`).
- Push copy never carries an answer, a message or a step title — only the sender's first name.
- Before each commit: `pnpm format && pnpm lint && pnpm typecheck && pnpm test` (server DB tests need `set -a; . frontend/.env.local; set +a`).
- Expo packages are added with `EXPO_OFFLINE=1 npx expo install <pkg>` from `mobile/`.

## Decisions taken as project lead (documented in the roadmap at the end)

1. **Finanze insieme (V1)** shows the total saved across project funds — the cahier (§10) puts shared expenses in V2.
2. **Leaving the space** closes it for both: the leaver is detached, the couple is marked closed for 30 days, only the former member can come back through the couple's invite link (then everything resumes). After 30 days, or when the remaining partner opens a new space, the couple's data is erased.
3. **Deleting the account** erases the user and the whole couple (answers, moods, projects), pushes « space closed » to the partner, and revokes the Sign in with Apple token when Apple keys are configured.
4. **Export** is a JSON file shared from the phone (share sheet), not an e-mail: no new provider.
5. **Ritual time:** a change applies tonight unless tonight's question has already opened; then it applies from tomorrow.
6. **Cycle** data stays on the phone. Only while she shares it does the server hold `lastStart` + `length`; un-sharing erases them. Explicit consent sheet before sharing.
7. **Lock:** shows at launch and after 5 minutes in background. The 4-digit code is per phone (salted SHA-256 in SecureStore). 5 wrong codes → 1-minute pause; 10 → sign out. « Codice dimenticato? » = sign in again, then choose a new code.
8. **Onboarding first step:** becomes step 1 of the project, before the template steps (Matrimonio 9, Viaggio 5, Casa 6, Bebè 5; Studi, Nuova vita, Altro start empty).
9. **Morning weather** notification (cahier §15) is added to Impostazioni, off by default, at a chosen time.
10. **Sign out** (« Esci dall'account ») is added under Account; legal links in Impostazioni and under the sign-in buttons.
11. Not in this tranche: project photos, Foto del giorno, ricordi and the secret garden (tranche 5); the subscription row (tranche 7).

## Review Focus

1. Export after a day where only the partner answered → the partner's text is absent (Task 4).
2. A stranger opens the invite link of a closed couple → refused, nothing revealed (Task 4).
3. Ritual time moved later after tonight's question opened → the question stays open, the change starts tomorrow (Task 3).
4. Onboarding projects submitted again → existing steps and funds survive (Task 2).
5. Money and date typing (`1.280,50`, `1280`, `31/02/2027`) → parsed or cleanly refused, never NaN (Task 6).

---

### Task 1: Database migration

**Files:**
- Modify: `frontend/prisma/schema.prisma`
- Create: `frontend/prisma/migrations/20261215180000_noidue_tranche2/migration.sql` (generated by `prisma migrate dev --create-only`, reviewed)
- Test: `frontend/src/lib/server/noidue/schema.test.ts`

**Produces:**
- `User`: `notificationsEnabled Boolean @default(true)`, `morningMoodTime String?`, `cycleLastStart String?`, `cycleLength Int?`, `appleRefreshToken String?` (encrypted).
- `Couple`: `since String?`, `city String?`, `ritualTimePrev String?`, `ritualTimeChangedDay String?`, `closedAt DateTime?`, `formerMemberId String?`.
- `LifeProject`: `targetDate String?`, `goalCents Int?`, `savedCents Int @default(0)`, `discuss Boolean @default(false)`, `updatedAt DateTime @default(now()) @updatedAt`, `steps ProjectStep[]`.
- `ProjectStep { id, projectId (Cascade), position Int, title String, ownerId String?, dueLabel String?, doneAt DateTime?, doneById String?, createdAt; @@index([projectId, position]) }`.

- [ ] Extend `schema.test.ts`: the new columns exist with their defaults (`savedCents` 0, `notificationsEnabled` true, `discuss` false); deleting a project deletes its steps.
- [ ] Run it, see it fail; edit the schema; `pnpm --filter frontend exec prisma migrate dev --name noidue_tranche2`; run again → pass.
- [ ] Commit.

### Task 2: Life projects on the server

**Files:**
- Create: `frontend/src/lib/server/noidue/projects.ts`, `frontend/src/lib/server/noidue/project-templates.ts`, `frontend/src/lib/server/noidue/projects.test.ts`
- Create routes: `frontend/src/app/api/couple/projects/[id]/route.ts` (PATCH, DELETE), `.../[id]/steps/route.ts` (POST), `.../[id]/steps/[stepId]/route.ts` (PATCH, DELETE)
- Modify: `frontend/src/app/api/couple/projects/route.ts` (PUT keeps onboarding, adds POST), `couple.ts` (DTO includes steps; `replaceProjects` moves to projects.ts), `push.ts` (kind `project_step`), `types.ts` + `mobile/src/api/types.ts`

**Interfaces (produces):**
- `TEMPLATES: Record<ProjectType, string[]>` — MATRIMONIO: Luogo, Budget, Fotografo, Inviti, Menù, Musica, Abiti, Fiori, Anelli e viaggio di nozze · VIAGGIO: Date, Voli, Alloggio, Itinerario, Valigie · CASA: Budget, Zona, Mutuo, Visite, Offerta, Trasloco · BEBE: Parlarne con calma, Visita dal medico, La stanza, Congedi, Il nome · others: [].
- `saveOnboardingProjects(userId, ProjectInput[], now) → CoupleState` — upsert by type: keeps existing projects (and their steps, fund), creates new ones with `[firstStep?, ...TEMPLATES[type]]`, deletes types no longer chosen.
- `addProject(userId, {type, title, targetLabel?, targetDate?}) → LifeProjectDTO`; `updateProject(userId, id, {title?, targetLabel?, targetDate?|null, goalCents?|null, savedCents?, addCents?, discuss?})`; `deleteProject(userId, id)`.
- `addStep(userId, projectId, {title, ownerId?|null, dueLabel?|null})`; `updateStep(userId, projectId, stepId, {title?, ownerId?, dueLabel?, done?})`; `deleteStep(...)`. `done: true` sets `doneAt`, `doneById` and enqueues `project_step` to the partner with dedupe key `step:<stepId>` (once ever).
- DTO: `ProjectStepDTO { id, title, ownerId: string|null, dueLabel: string|null, done: boolean }`; `LifeProjectDTO` += `targetDate, goalCents, savedCents, discuss, steps`.
- Validation: title 1–60, dueLabel ≤ 30, ownerId ∈ {null, me, partner}, cents 0–100 000 000, at most 30 steps and 12 projects, date `YYYY-MM-DD` real calendar date. Errors: `INVALID_INPUT`, `NOT_FOUND` (other couple's ids → 404, never 403).

- [ ] Tests: template steps (Matrimonio 9, Bebè 5 — with first step → 10 and 6, first step first); resubmitting onboarding keeps a project's steps, done flags and savedCents (Review Focus 4); `addCents` is atomic (two parallel +500 → +1000); step done enqueues one push even after undo/redo; a project id of another couple → `NOT_FOUND`; ownerId of a stranger → `INVALID_INPUT`.
- [ ] Implement; run `vitest run src/lib/server/noidue/projects.test.ts` → pass; full suite → pass.
- [ ] Commit.

### Task 3: Couple settings, ritual time, notification preferences

**Files:**
- Create: `frontend/src/lib/server/noidue/ritual-time.ts` + test
- Modify: `couple.ts` (`updateSettings` gains `since`, `city`; ritual change rule + partner push `ritual_time`), `ritual.ts` (`isEvening` uses `effectiveRitualTime`), `push-delivery.ts` (reminder uses effective time; skip users with `notificationsEnabled=false`, status `SKIPPED`), `app/api/cron/couple-ritual/route.ts` (morning weather), `app/api/me/profile/route.ts` (GET; PATCH `notificationsEnabled`, `morningMoodTime` nullable), `push.ts` (kinds `ritual_time`, `morning_mood`)

**Interfaces:**
- `effectiveRitualTime(c: {ritualTime, ritualTimePrev, ritualTimeChangedDay}, day) → 'HH:MM'`.
- `planRitualTimeChange(c, newTime, now) → { ritualTime, ritualTimePrev: string|null, ritualTimeChangedDay: string|null, fromTomorrow: boolean }` — `fromTomorrow` when `localTime(now) >= effectiveRitualTime(c, today)`.
- `CoupleState` += `since, city, ritualTimeFromTomorrow: boolean` (true on the change day when deferred).
- Morning push: user has `morningMoodTime`, notifications on, couple complete, no mood today, local time in `[morningMoodTime, +60 min)`, dedupe `morning:<userId>:<day>`.

- [ ] Tests (Review Focus 3): change 20:30→21:30 at 20:45 → still evening today, 21:30 tomorrow; at 19:00 → 21:30 tonight; partner gets one `ritual_time` push; since `2026-02-30` refused; city > 40 chars refused; disabled notifications → job `SKIPPED`, no Expo call; morning push only once, not after a mood.
- [ ] Implement, run, commit.

### Task 4: Account lifecycle — leave, delete, export, Apple revocation

**Files:**
- Create: `frontend/src/lib/server/noidue/account.ts` + test, `frontend/src/lib/server/noidue/apple-revoke.ts` + test
- Create routes: `app/api/couple/leave/route.ts` (POST), `app/api/me/route.ts` (DELETE, body `{confirm: true}`), `app/api/me/export/route.ts` (GET)
- Modify: `couple.ts` (`loadCoupleContext` refuses closed couples with `COUPLE_CLOSED` 409; `joinCouple` reopens a closed couple only for `formerMemberId`, others get `COUPLE_FULL`; `toState` exposes `closed`), `app/api/cron/couple-ritual/route.ts` (calls `purgeClosedCouples`), `mobile-auth.ts` + route (optional `authorizationCode` for Apple), `push.ts` (kinds `partner_left`, `space_closed`)

**Interfaces:**
- `leaveCouple(userId, now) → void`: detaches the caller, sets `closedAt`, `formerMemberId`, pushes `partner_left` to the partner. A waiting couple (alone) is simply deleted.
- `startOver(userId) → void` (remaining partner opens a new space): detaches; deletes the couple when nobody is left.
- `deleteAccount(userId, now) → void`: pushes `space_closed` to the partner, revokes Apple, deletes the couple (cascade) then the user; idempotent.
- `exportData(userId, now) → NoidueExport` (`{ version: 1, exportedAt, me, couple, days: [{day, question, mine, partner?}], moods, projects }`) — partner text only where mine exists (Review Focus 1).
- `purgeClosedCouples(now) → number` — couples closed more than 30 days ago.
- `exchangeAppleCode(code) → string|null` and `revokeAppleToken(token) → boolean` — no-ops unless `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `APPLE_BUNDLE_ID` and `NOIDUE_DATA_KEY` are set.
- `CoupleState.closed: { at: string; formerMemberName: string|null } | null`.

- [ ] Tests: export omits an unsealed partner answer; leave → partner's today returns `COUPLE_CLOSED`, a stranger joining the closed code gets `COUPLE_FULL` (Review Focus 2), the former member rejoins and finds the answers; purge at day 31 erases answers; delete → partner `getCoupleState` null, user row gone, second delete → 401/404 without crash; Apple revoke called with the stored token (fetch mocked) and skipped without keys.
- [ ] Implement, run, commit.

### Task 5: Invite preview, « Ne parliamo », cycle sharing

**Files:**
- Create: `app/api/invite/[code]/route.ts` (GET, public, IP-limited), `frontend/src/lib/server/noidue/cycle.ts` + test, `app/api/me/cycle/route.ts` (PUT share, DELETE unshare)
- Modify: `join-limit.ts` (`takeInvitePreview(req)`), `content.ts` (7 project questions `progetto-<type>`, excluded from rotation), `ritual.ts` (`questionFor` serves a `discuss` project first and clears the flag in the same transaction), `couple.ts` (`me.role: 'CREATOR'|'JOINER'`, `partnerCycle: {nextStart}|null`)

**Interfaces:**
- `GET /api/invite/:code → { inviter: string, status: 'OPEN'|'EXPIRED'|'FULL' }` or 404; 429 when limited.
- `nextCycleStart(lastStart, length, today) → 'YYYY-MM-DD'`; `shareCycle(userId, {lastStart, length 21–40})`; `unshareCycle(userId)`.

- [ ] Tests: preview hides everything but the first name; expired/full statuses; limiter after 30 calls; a discuss project becomes tonight's question once, then normal rotation; normal rotation never picks a project question; next cycle start rolls forward past today; partner sees `partnerCycle` only while shared.
- [ ] Implement, run, commit.

### Task 6: Pure helpers in the app

**Files:** Create in `mobile/src/lib/`: `countdown.ts`, `money.ts`, `pin.ts`, `cycle.ts` (+ tests); modify `dates.ts` (+ test).

**Interfaces:**
- `parseDateInput('14/02/2024') → '2024-02-14' | null`; `formatDay('2026-12-19') → '19 dic'`.
- `parseQuando(text, today) → { date: string; approx: boolean } | null` (forms: `giugno 2027`, `estate 2028`, `fine 2027`, `tra circa 18 mesi`, `tra un anno`, `maggio`); `countdownLabel({targetDate, targetLabel}, today) → string | null` (`Tra 186 giorni`, `Domani`, `Oggi`, `Tra circa 18 mesi`, `Tra circa un anno`; past → null).
- `togetherLabel(since, today) → 'Insieme da 1 anno e 4 mesi'`; `nextAnniversary(since, today) → { date, days }`; `nearestCountdowns(state, today, 3) → { key, label, days, icon }[]` (exact dates only + anniversary).
- `formatEuro(cents) → '2.400 €'`; `parseEuroInput(s) → cents | null`.
- `hashPin(pin, salt) → Promise<string>`; `pinPolicy(failures) → { waitMs: number; signOut: boolean }` (5 → 60 000, 10 → signOut).
- `nextStart(lastStart, length, today)` (same rule as the server).

- [ ] Tests incl. Review Focus 5 (`1.280,50` → 128050, `1280` → 128000, `abc` → null, `31/02/2027` → null), past dates → null, leap years, `Tra circa un anno` for 12–17 months.
- [ ] Implement, run `npx vitest run` in `mobile/`, commit.

### Task 7: Noi tab

**Files:** Modify `mobile/src/app/(tabs)/noi.tsx`; create `mobile/src/components/noi.tsx` (MeteoNoi, WeekStrip, ProjectCard, StepRow, Celebration, PracticalCards, CycleCard) and sheets in `mobile/src/components/noi-sheets.tsx` (ProjectSheet, StepSheet, FundSheet, CycleSheet, StorySheet); hooks in `mobile/src/api/hooks.ts`; server `mood.ts` week items gain `mine`, `partner`, full `sky`.

Order on screen (mockup 07): header (monogram, gear → `/impostazioni`, names, `togetherLabel · city` or « Aggiungete la data del vostro inizio »), Meteo di noi (my pills, partner read-only « Lo sceglie lui/lei » → neutral « Lo sceglie {nome} », sky arch, « {nome} è stato avvisato » neutral wording, gestures when partner low, week strip with day detail), I vostri progetti (+ Aggiungi; one card open at a time; badge countdown; `x di n tappe · %`; steps with owner badge and due label; « Segna come fatto » on the current step; celebration 3 s; fund line and bar; empty and all-done states), Finanze insieme + Ciclo cards, loading skeleton, offline notice.

- [ ] Browser check (dev login) of: example, missing mood, both low, celebration, project without steps, loading.
- [ ] Commit.

### Task 8: Impostazioni, account screens, legal pages

**Files:** Create `mobile/src/app/impostazioni.tsx`, `mobile/src/components/impostazioni.tsx` (rows, sheets: time, morning, leave, delete), `mobile/src/app/account-eliminato.tsx`, `mobile/src/app/spazio-chiuso.tsx`, `mobile/src/lib/export.ts` (write JSON + share), `mobile/src/components/sign-in.tsx` (SignInButtons + LegalLine, used by accedi and invito); `frontend/src/app/privacy/page.tsx`, `frontend/src/app/termini/page.tsx` (+ shape test: Italian, `runtime` not needed for pages); modify `lib/routing.ts` (closed couple → `/spazio-chiuso`).

- [ ] Sections as mockup 08: header card, Il rituale (chips 20:00/20:30/21:00/21:30 + current if other; toast « Da stasera alle … » or « Da domani alle … »; Avvisi; Meteo del mattino), Privacy e sicurezza (Face ID + code, Blocca subito, Scarica i vostri ricordi), Spazio di coppia (« Con {nome}, dal … », Esci dallo spazio), Account (Elimina il mio account with checkbox, export offered first; Esci dall'account), footer + legal links.
- [ ] Routing test: closed couple → `/spazio-chiuso`; no couple → onboarding.
- [ ] Browser check, commit.

### Task 9: Lock screen and backup code

**Files:** Rewrite `mobile/src/lock/LockGate.tsx`; create `LockScreen.tsx`, `PinPad.tsx`, `PinSetup.tsx`; modify `shouldLock.ts` (`LOCK_AFTER_MS = 300_000`) + test; `state/account-data.ts` wipes the PIN keys.

- [ ] States: locked, scanning, not recognised (« Riconoscimento non riuscito »), code, wrong code, pause after 5 failures; PIN setup when lock is on and no code on this phone; « Codice dimenticato? » → sign out.
- [ ] Unit tests for the policy; browser check of the code pad on web (Face ID skipped on web); commit.

### Task 10: The invited partner (Marco)

**Files:** Rewrite `mobile/src/app/invito/[code].tsx` (preview → invitation, expired, full, network error; signed in → join), create `mobile/src/app/inizio/gia-in-coppia.tsx`, modify `inizio/progetti.tsx` (JOINER with projects → « Ci sto » / « Ne parliamo » list), `inizio/codice.tsx` (ALREADY_IN_COUPLE → gia-in-coppia), `accedi.tsx` (uses SignInButtons + LegalLine).

- [ ] Browser check of each state, commit.

### Task 11: Oggi countdowns

**Files:** Modify `mobile/src/components/oggi.tsx` (CountdownCard: up to 3 tiles, tap → Noi; hidden when empty), `app/(tabs)/oggi.tsx`.

- [ ] Browser check, commit.

### Task 12: Docs, audit, verification, push

- [ ] Update `FEUILLE-DE-ROUTE.md` (states and functions), `STORES.md` (Apple revocation keys, `NOIDUE_DATA_KEY`, legal identity env `LEGAL_NAME`, `LEGAL_EMAIL`), `GUIDE.md`.
- [ ] Code review skill on the tranche diff; fix; re-review until zero findings.
- [ ] `pnpm smoke:noidue` extended (projects, leave, delete); full checks; push to `noidue`; CI green.
