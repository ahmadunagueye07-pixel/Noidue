# « A doppio filo » — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** le cœur de la semaine, tissé à deux : vivant sur l'accueil, fini le dimanche, gardé dans une collection, bordé d'or par une phrase écrite à deux moitiés.

**Architecture:** aucun cœur en base : le serveur les calcule depuis `Mood` et `DayRecord` (`hearts.ts`) ; une seule table nouvelle, `SentenceHalf`. Le dessin et ses règles vivent dans un fichier pur, `filo.ts`, identique dans `mobile/` et `frontend/`. Les images à partager sont dessinées par le serveur.

**Tech Stack:** Next.js 16 route handlers, `next/og`, Prisma 5, Vitest ; Expo SDK 58, react-native-svg, `Animated` de React Native, TanStack Query.

**Spec:** `docs/superpowers/specs/2026-12-27-a-doppio-filo-design.md`

## Global Constraints

- Chaque route : `export const runtime = 'nodejs'`, par `coupleRoute` (connexion + CSRF).
- Règle d'or : réponse et moitié de phrase du partenaire seulement si la mienne est scellée, dans une seule fonction chacune.
- Italien neutre, sans point d'exclamation, apostrophes droites ; « à relire par un natif ».
- Couleurs exactes de la spec ; mouvement réduit = rien ne respire, le fil est là.
- Aucune dépendance nouvelle ; aucun fichier protégé de CLAUDE.md modifié.
- `mobile/src/api/types.ts` changé → `SHAPE` de `state/snapshot.ts` mis à jour.
- Avant chaque commit : `pnpm format && pnpm lint && pnpm typecheck && pnpm test`.

## Review Focus

1. Un couple qui commence un jeudi : lundi à mercredi restent vides, jamais « manqués ».
2. Minuit passe, écran ouvert, un dimanche : le cœur de la semaine se vide sans erreur, celui d'avant est annoncé.
3. Les deux scellent leur moitié de phrase à la même seconde : jamais deux débuts, l'ourlet apparaît chez les deux.
4. Toucher le fil de ce soir avant d'avoir ouvert les réponses : rien n'est dévoilé.
5. Un prénom long, une phrase de 46 lettres larges, un téléphone de 320 points : rien ne déborde, ni à l'écran ni sur l'image.

---

### Task 1: Règles et dessin du cœur (`filo.ts`)

**Files:** Create `mobile/src/lib/filo.ts`, sa copie `frontend/src/lib/server/noidue/filo.ts` ; Tests `mobile/src/lib/filo.test.ts`, `frontend/src/lib/server/noidue/filo-copy.test.ts`.

**Interfaces (Produces):**
- `type Meteo` ; `THREAD: Record<Meteo, string>`, `LINEN`, `PALE`, `HEM`
- `Thread { state: 'passed' | 'missed' | 'waiting' | 'next' | 'before'; color: string | null }`
- `threadOf({ day, mood, crossed }, today, first) → Thread`
- `Weave { left: Thread[]; right: Thread[] }` ; `crossed(weave, i) → boolean`
- `HEART`, `HEM_LENGTH = 362`, `THREAD_LENGTH = 108`, `EDGE_OFFSET = 78`, `way(side, i, offset?)`, `OVER`, `LOOM`, `cut(color)`
- `threadAt(x, y, weave) → { side: 'left' | 'right'; index } | null` (repère du `viewBox`)

- [ ] Tests : les cinq couleurs ; sans meteo → lin ; passé sans réponse → pâle ; avant le premier jour → rien ; ce soir avec meteo → `waiting` ; après aujourd'hui → `next`. Dessus/dessous : les cases (i + j) impaires sont à droite. `threadAt` : la pointe, les deux lobes, une case où le fil du dessus n'a pas traversé rend celui du dessous, dehors → `null`.
- [ ] Les deux copies sont identiques, octet pour octet.

### Task 2: Serveur — ce que l'accueil doit savoir

**Files:** Modify `types.ts` (`EveningDTO { day; both; mine; partner }`, `TodayDTO.lastHeart: string | null`), `flame.ts` (`weekEvenings`), `mood.ts` (`diaryFor`) ; Tests `flame.test.ts`, `ritual.test.ts`.

- [ ] Tests : `mine`/`partner` par personne ; `lastHeart` = lundi de la semaine passée si au moins un fil y a traversé, sinon `null`.

### Task 3: App — le cœur sur l'accueil

**Files:** Create `mobile/src/components/filo.tsx` (`Cuore`, `CuoreArco`, `MiniCuore`), `mobile/src/lib/settimana.ts` (`weaveOfToday(today, role, { queued })`, `heartLabel`) ; Modify `components/rituale.tsx`, `lib/rituale.ts`, `components/percorso.tsx`, `components/rows.tsx` (`aside`), `components/skeleton.tsx`, `app/(tabs)/oggi.tsx`, `state/ti-penso.ts` (le battement), `api/types.ts`, `state/snapshot.ts` ; Tests `settimana.test.ts`, `rituale.test.ts`.

**Interfaces (Produces):** `Cuore({ weave, hem?, width, live?, fresh?, lit? })` ; `beatHeart()` appelé par `HeartWatch`.

- [ ] Tests purs : le même cœur vu des deux téléphones ; humeur changée à l'instant → couleur changée ; réponse en attente du réseau → mon fil passé ; nouveaux textes de `ritualView`.
- [ ] `Pane`, `WeekWindows`, `EveningsStrip`, `weekWindows` retirés ; la flamme sur la ligne du percorso.
- [ ] Le fil qui arrive pendant l'absence traverse à l'ouverture, une seule fois (préférence `fili:<lundi>`).
- [ ] Vérifier dans le navigateur à 320, 360, 390 et 820 points, mouvement normal et réduit. Montrer une vraie capture au porteur.

### Task 4: App — le cœur dans Domanda

**Files:** Modify `app/(tabs)/domanda.tsx`, `components/domanda.tsx` (`QuestionHero({ emblem })`), `components/rituale.tsx` (`DiscoverCard`, `EveningDone`).

- [ ] Après ma réponse, mon fil traverse ; à l'ouverture, le dernier fil traverse après l'animation des deux moitiés ; fin de soirée sans fenêtres ; le dimanche, « Il cuore della settimana ».

### Task 5: Serveur — semaines, soirée, bulletin

**Files:** Create `hearts.ts`, `bulletin.ts`, `frontend/content/bollettino.it.json`, routes `app/api/couple/hearts/route.ts`, `hearts/[week]/route.ts`, `evenings/[day]/route.ts` ; Modify `types.ts` ; Tests `hearts.test.ts`, `bulletin.test.ts`, `app/api/couple/hearts-routes.test.ts`.

**Interfaces (Produces):**
- `HeartDayDTO { day; mine: { mood; crossed }; partner: { mood; crossed } }`, `HeartDTO { week; days; hem }`
- `listHearts(userId, { cursor?, limit? }, now?) → HeartsDTO { today; first; items; total; nextCursor }`
- `heartOfWeek(userId, week, now?) → HeartDetailDTO` (+ `finished`, `bulletin`, `sentence`)
- `eveningOf(userId, day, now?) → EveningDetailDTO`
- `bulletinOf(days, week) → { text; forecast; gesture }`

- [ ] Tests : semaine sans réponse absente de la liste ; pages sans trou ni doublon ; semaine d'un jour qui n'est pas un lundi, future ou d'avant le couple → 400/404 ; règle d'or sur la soirée ; un autre couple ne voit rien ; bulletin identique pour les deux, aucun mot de reproche, toutes les combinaisons produisent une phrase propre.

### Task 6: App — la semaine et la collection

**Files:** Create `app/cuori/index.tsx`, `app/cuori/[week].tsx`, `components/cuori-settimana.tsx`, `lib/collezione.ts` (+ test), `api/heart-hooks.ts` ; Modify `_layout.tsx`, `noi.tsx`, `oggi.tsx` (ligne du cœur de la semaine passée), `lib/errors.it.ts`.

- [ ] Toucher un jour ou un fil ouvre la soirée ; ce soir conduit à Domanda tant que les réponses ne sont pas ouvertes ; « Tenetelo » mène à la collection ; états vide, hors ligne, chargement.

### Task 7: Images — la semaine et l'affiche

**Files:** Create `heart-image.tsx`, `frontend/assets/fonts/*`, route `app/api/couple/hearts/image/route.ts` ; Modify `next.config.ts` (polices suivies), `mobile/src/lib/media.ts` ou `lib/condividi.ts`, écrans de la Task 6 ; Tests `heart-image.test.ts`, `hearts-routes.test.ts`.

- [ ] PNG 1080 × 1350 (semaine), A4 (affiche), sous 4 Mo ; aucune réponse, aucune phrase ; prénoms longs et absents ; téléchargement, partage et message d'échec dans l'app.

### Task 8: « La frase a metà »

**Files:** Modify `schema.prisma` + migration `20261227120000_noidue_frase_a_meta` ; Create `sentence.ts`, `frontend/content/frasi.it.json`, route `app/api/couple/sentence/route.ts`, `mobile/src/components/frase.tsx`, `mobile/src/lib/frase.ts` ; Modify `types.ts`, `ritual.ts`, `push.ts`, `push-delivery.ts`, `account.ts`, `legal.ts`, `push/routes.ts`, Oggi, Domanda, la page de la semaine ; Tests `sentence.test.ts`, `sentence-route.test.ts`, `frase.test.ts`.

**Interfaces (Produces):** `SentenceHalf { coupleId; week; userId; promptId; first; text; clientId; sealedAt }` unique `[coupleId, week, userId]` et `[coupleId, week, first]` ; `sentenceFor(ctx, now) → SentenceDTO | null` ; `sealHalf(userId, { week, text, clientId }, now?)`.

- [ ] Tests : fermée avant le mercredi à l'heure du rituel ; règle d'or ; deux envois à la même seconde ; même marque rejouée ; 47 caractères, retour à la ligne, vide → refus ; ponctuation finale retirée ; liste allongée au milieu d'une phrase ; rôles alternés sur deux tours ; export ; une notification par semaine et par sens, sans le texte.

### Task 9: Audit et livraison

- [ ] Revue de code (xhigh) et de sécurité, corrections ; suites complètes ; laboratoire à deux téléphones ; serveur de test et essais en ligne ; deux versions Android ; GUIDE, FEUILLE-DE-ROUTE ; rapport et liste de ce qu'il faut avant les stores.
