# Noidue, l'expérience premium — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** l'app qui existe, rendue premium : une échelle de texte, des pièces communes, un rituel du soir lisible du premier coup d'œil et une révélation qui se vit, sans toucher aux fonctions.

**Architecture:** seuls le rendu et les textes de `mobile/` changent. Une échelle dans `theme/type.ts`, quelques pièces communes dans `components/`, puis chaque écran l'un après l'autre. Les règles pures restent dans `lib/`, testées d'abord.

**Tech Stack:** Expo SDK 58, React Native 0.88 (`Animated`, `Modal`, `KeyboardAvoidingView`), expo-router 58, react-native-svg, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-noidue-ux-premium-design.md`

## Global Constraints

- Aucune fonction retirée, aucune route, aucune migration, aucune dépendance nouvelle ; aucun fichier protégé de CLAUDE.md modifié.
- États, brouillons, file hors ligne, sondage, verrou : la logique reste au caractère près.
- Rien sous 13 px ; une phrase à 14 px au moins ; texte à 4,5:1 au moins ; toucher à 44 px au moins.
- Italien neutre, sans point d'exclamation, apostrophes droites ; « à relire par un natif ».
- Mouvement réduit : rien ne bouge, tout est là. Animations par `useNativeDriver` hors du web.
- Le cœur tissé et les animations de cœur demandées restent.
- Une largeur de 320 à 820 points ; clavier ouvert compris.
- Avant chaque commit : `pnpm format && pnpm lint && pnpm typecheck && pnpm test`.

## Review Focus

1. Le clavier s'ouvre, puis l'app passe en arrière-plan ou la réponse part : l'écran retrouve sa forme entière, le brouillon est intact.
2. La réponse de l'autre arrive pendant que j'écris : rien ne bouge sous mes doigts.
3. On quitte l'onglet au milieu de la révélation, puis on revient : les deux réponses sont là, entières.
4. Prénom très long, question de 120 signes, réponse de 5 000 signes, téléphone de 320 points : rien ne sort de son cadre.
5. Texte agrandi à 130 % dans les réglages du téléphone : aucun mot coupé dans un bouton, une étiquette ou un onglet.

---

### Task 1: Une échelle de texte, une seule

**Files:** Create `theme/fonts.ts` (les fichiers de police) ; Modify `theme/type.ts`, puis tous les fichiers à `fontSize` ; Test `theme/type.test.ts`.

**Interfaces (Produces):** `font.{title, said, initial, text, strong, bold}` ; `type.{display, hero, page, title, card, verse, quoteBig, quote, figure, code, timer, lead, body, bodyBold, text, textStrong, textBold, small, smallStrong, label, meta, button, input}` : police, taille, interligne, sans couleur ; `questionSteps` ; `initial(size)` pour la lettre d'un visage.

- [x] Test : aucune taille de l'échelle sous 13 ; interligne ≥ 1,08 × la taille ; les titres et les chiffres en `lining-nums`.
- [x] Test : hors de `theme/`, aucun `fontSize:`, `lineHeight:`, `letterSpacing:` ni nom de police écrit à la main.
- [x] Conversion par script sur l'arbre TypeScript, puis relecture écran par écran.

### Task 2: Les pièces communes

**Files:** Create `components/{press,header,form,steps}.tsx`, `components/typing.ts` ; Modify `theme/colors.ts`, `components/{ui,sheet,rows,avatar}.tsx`, `components/motion.ts`, les pages secondaires ; Test `theme/colors.test.ts`.

**Interfaces (Produces):**
- `RoundButton({ icon, label, onPress, hint?, dark? })`, `PillButton`, `PageHeader({ title?, over?, sub?, onBack, action? })`, `SectionHead({ title, children? })`, `PageFooter({ children, plain? })`, `useOverflow()`.
- `Hint`, `Chip`, `ConfirmBox`, `ConfirmDelete` (`form.tsx`) ; `Avatar({ name, who, size })`.
- `Press` : `Pressable` qui cède (97 %) ; `useRise()` pour la feuille ; `useArrival(delay)` pour ce qui apparaît ; `useTyping(active)` : clavier ouvert ou non.
- `Sheet`, `ConfirmSheet` : fond en fondu, feuille qui monte de 48 px en 260 ms.
- `off`, `radius`, `TOUCH`, `goldLight`, `blush`, `blushDeep` dans `theme/colors.ts`.

- [x] Boutons éteints : fond sable, texte `soft` ; toutes les transparences d'état éteint remplacées.
- [x] `ConfirmSeal`, `InviteSheet`, la confirmation du jardin : sur `Sheet` ou `ConfirmSheet`.
- [x] Impostazioni, Cuori (3), Frase, Ricordi (2), Archivio, Serata, Gioco : `PageHeader`.

### Task 3: Oggi

**Files:** Modify `lib/{dates,settimana,rituale,cuori}.ts`, `components/{rituale,oggi,percorso,cuori,skeleton}.tsx`, `app/(tabs)/oggi.tsx` ; Tests des `lib`.

**Interfaces (Produces):** `RitualSteps({ steps, tone, onStep? })` ; `homeSpacing(width, room)`, `questionSize(...)` ; `questionMeta(q)` ; `GestureTiles` ; `DRIFT` : six cœurs, dans les deux marges.

- [x] Tests d'abord : la salutation tient sur une ligne ; la taille de la question ; la largeur du cœur ; les cœurs qui montent restent dans les marges.
- [x] Ordre de la carte : question, visages et cœur, pas, bouton. Le bouton en vue sans défiler à 360 × 740.
- [x] Nouveauté, puis « Per voi, oggi » : percorso, ascoltarsi, giocare, costruire.

### Task 4: Domanda — répondre et attendre

**Files:** Modify `components/domanda.tsx`, `app/(tabs)/domanda.tsx`, `lib/sealed.ts` ; Tests `sealed.test.ts`.

**Interfaces (Produces):** `phaseOf`, `sealText`, `veilModel → { sealed, title, line }`, `onQuestion` (`lib/sealed.ts`) ; `writingSize` : la question se resserre quand le clavier est ouvert ; `AnswerField`, `SealedHead`, `MySealedAnswer`, `SealedVeil`.

- [x] Le texte tapé ne compte pas dans la hauteur de la case (Yoga) : question, case et bouton restent en vue, à 320 × 640 et à 130 %.
- [x] Un seul verbe, « Sigilla » ; une seule phrase d'avertissement ; confirmation gardée.
- [x] Clavier ouvert : en-tête, partenaire et rangées cachés ; fermé (même sans quitter la case, sur Android) : tout revient.
- [x] Attente : l'état d'abord, puis la question, ma réponse, le voile.

### Task 5: Domanda — découvrir et finir

**Files:** Create `lib/svelare.ts` ; Modify `components/{cuori,domanda,rituale}.tsx`, `app/(tabs)/domanda.tsx`, `app/domanda/[day].tsx` ; Tests `svelare.test.ts`.

**Interfaces (Produces):** `JOIN: { covered, closed, lifts, gone }`, `REVEAL: { threads, theirs, mine, after }` en ms depuis le toucher ; `sinceReveal(at, now)` ; `Arrives`.

- [x] Le grand cœur s'efface pendant que la page apparaît ; aucune page vide.
- [x] La réponse de l'autre d'abord, ses réactions attachées ; la mienne ensuite.
- [x] Rouvrir l'onglet : tout est là, sans rejouer.
- [x] Fin de soirée : « Domani alle 21:00… », à l'heure du couple.

### Task 6: Noi

**Files:** Modify `components/{noi,noi-dates,skeleton}.tsx`, `lib/noi.ts`, `app/(tabs)/noi.tsx` ; Tests `noi.test.ts`.

**Interfaces (Produces):** `moodRow(name, mood)`, `nextStepLine(project)`, `weekHint(week)`.

- [x] En-tête à gauche avec les deux visages ; météo de chacun en une ligne ; la semaine dans sa carte ; projets fermés au départ, prochaine étape en vue ; trois dates d'abord ; monogramme en signature.

### Task 7: Giochi et la partie

**Files:** Modify `lib/giochi.ts`, `components/giochi.tsx`, `components/partita*.tsx`, `app/(tabs)/giochi.tsx`, `app/gioco/[id].tsx` ; Tests `giochi.test.ts`.

- [x] « 5 min » ; titre avant la grille ; carte Premium lisible, cadenas ; feuille Premium jamais coupée.

### Task 8: Souvenirs, cœurs, phrase, archives

**Files:** Modify `components/ricordi*.tsx`, `app/ricordi/*`, `app/cuori/*`, `components/cuori-settimana.tsx`, `app/frase.tsx`, `app/domanda/archivio.tsx`.

- [x] Filtres d'Archivio sur une ligne qui défile ; Ricordi vide avec une seule invitation ; titres à gauche partout.

### Task 9: Premiers pas, invitation, réglages, verrou

**Files:** Create `lib/arch.ts` ; Modify `components/{inizio,sign-in}.tsx`, `app/inizio/*`, `app/invito/[code].tsx`, `components/impostazioni.tsx`, `app/impostazioni.tsx`, `lock/*`, `app/account-eliminato.tsx`, `app/spazio-chiuso.tsx`, `frontend/src/app/invito/[code]/page.tsx`, `frontend/src/app/layout.tsx` ; Tests `lib/arch.test.ts`, `frontend/src/app/invito/invito-page.test.ts`.

**Interfaces (Produces):** `archFor(room, max?)` ; `ArchPage`, `StateView` (pied fixe) ; `CodeInput` : six cases qui se partagent la largeur.

- [x] Six cases qui tiennent dans la page à 320 ; code en chiffres alignés ; pied fixe commun à Progetti et Privacy ; « Ci sto » et « Ne parliamo » visibles tous les deux.
- [x] La page web de l'invitation : arche, mêmes mots, mêmes polices, aperçu dans WhatsApp.

### Task 10: Mouvements

- [x] Fondu entre les onglets et point doré, glissement vers chaque page, feuille, bouton, révélation ; tout coupé si le mouvement est réduit.

### Task 11: Italien

- [x] Relecture des 1 588 textes de l'app, des notifications, des parcours et des jeux ; un geste, un verbe ; « caratteri » partout ; garde-fou `lib/testi.test.ts`.

### Task 12: Contrôles

- [ ] Tours d'écran à 320, 360, 412, 820 ; clavier ouvert ; texte à 130 % ; mouvement réduit ; hors ligne ; deux téléphones à la fois ; toutes les suites ; relecture du code et revue de sécurité.

### Task 13: Livraison

- [ ] Serveur d'essai, deux versions Android, documents, images avant et après, rapport en français simple.
