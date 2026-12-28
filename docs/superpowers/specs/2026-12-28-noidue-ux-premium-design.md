# Noidue, l'expérience premium — audit et design

Date : 28 décembre 2026. Demandé par le porteur (« Mission : audit et amélioration
UX/UI premium de Noidue ») : perfectionner l'app qui existe, sans rien
reconstruire, sans rien retirer. Choix techniques délégués.

## Ce qui ne change pas

Les fonctions, les règles du rituel (on répond avant de découvrir), les échanges
entre les deux partenaires, la base de données, la connexion, la synchronisation,
les notifications (quand et à qui), les jeux, les défis, les souvenirs, les dates.
**Aucune migration, aucune route, aucune dépendance nouvelle.** L'identité reste :
bordeaux, crème, rose, terracotta, or ; Cormorant Garamond et Nunito ; le cœur
tissé à deux et les animations de cœur que le porteur a demandées.

## L'audit : ce qui a été regardé

Tous les écrans, à 320 × 640, 360 × 740 et 412 × 915, à deux partenaires, avec un
couple installé depuis trois mois : 58 vues, plus le relevé des 387 styles de texte.

### Les vrais défauts

| # | Défaut | Cause |
|---|---|---|
| 1 | Textes trop petits : 11 px (étiquettes, onglets), 12–13 px (états, dates, aides) | L'échelle `theme/type.ts` n'est utilisée nulle part : 48 fichiers écrivent leurs propres tailles |
| 2 | Titres de 26 à 38 px, tantôt à gauche, tantôt au centre ; retour « ‹ Noi » ici, chevron seul là | Pas d'en-tête commun |
| 3 | États éteints illisibles : bouton 1,7:1, réglage 2,0:1, jeu Premium 2,4:1 | Éteints par transparence |
| 4 | Oggi : le cœur prend le haut de la carte, la question vient après ; salutation sur deux lignes ; cœurs qui passent sous les textes | Ordre de la carte, en-tête trop chargé |
| 5 | Domanda, clavier ouvert : la case où l'on écrit est hors de vue | La carte de la question garde toute sa taille |
| 6 | Domanda : le même avertissement trois fois, deux verbes pour un geste (« Salva », « Sigilla ») | Textes ajoutés par couches |
| 7 | Attente : après avoir scellé, rien en haut ne dit que c'est fait | L'état est sous la question |
| 8 | Révélation : page vide, puis tout d'un coup, deux cœurs superposés ; la réponse de l'autre sous le bord | Une seule animation pour tout |
| 9 | Noi : six écrans de haut ; cinq humeurs grisées pour dire une chose ; un projet toujours ouvert | Tout est déplié |
| 10 | Feuilles : l'ombre du bouton coupée en rectangle, le fond sombre glisse avec la feuille, cinq copies faites à la main | Marges et animation de la fenêtre |
| 11 | Chiffres d'une autre époque (« 1 » lu « I », « 0 » lu « o ») dans les prix, les heures, le code | Chiffres elzéviriens par défaut de Cormorant |
| 12 | Codice : les six cases dépassent les marges à 360 ; Privacy : lignes coupées sous le bouton ; Giochi : « 2 · 5 min » ; Archivio : trois rangées de filtres ; Ricordi vide : deux fois le même bouton | Cas par cas |

## Le design

### 1. Une échelle de texte, une seule

`theme/type.ts` porte toutes les tailles ; un écran ne fait que choisir un nom.
**Rien sous 13 px, une phrase à 14 px au moins** (15 pour tout ce qui se lit d'un
trait), un titre de page à 32 px partout. Les étiquettes passent des capitales
espacées à une ligne normale, 13 px gras. Chiffres alignés (`lining-nums`) dans tous
les titres. Un test lit les sources et refuse une taille écrite à la main.

Serif : `display` 40 · `hero` 34 · `page` 32 · `title` 27 · `card` 23 · `figure` 30 ·
`code` 38 · `timer` 64, et les mots du couple en italique : `verse` 30 · `quoteBig` 24 ·
`quote` 21. Sans : `lead` 17 · `body` 16 · `text` 15 · `small` 14 · `label` et `meta`
13 · `button` 17 · `input` 16. La question a ses paliers (`questionSteps`), du plus
grand qui tient au plus petit lisible.

### 2. Des pièces communes

- **Bouton rond** 44 px (56 sous le doigt), blanc à filet doré : retour, fermer, réglages.
- **En-tête de page** : retour, titre à gauche, une action au plus à droite.
- **Pied fixe** : filet doré quand quelque chose passe dessous, rien ne disparaît.
- **Feuille** : le fond apparaît, la feuille monte ; l'ombre du bouton entière ; toutes
  les confirmations passent par la même.
- **États éteints** : sable et brun doux (4,9:1), jamais de transparence. Un choix
  pris est bordeaux partout.
- Un appui se voit : le bouton cède à peine (97 %), sans mouvement si le téléphone le
  demande.
- Deux couleurs de plus, tirées de la palette : `goldLight` (l'or lisible sur le
  bordeaux, 6,8:1) et `blush` (le rose en aplat clair).

### 3. Oggi

En-tête : le jour en petit, la salutation sur une ligne ; le monogramme passe en
signature au bas de Noi. **La question d'abord**, en grand, dans la carte bordeaux ;
dessous le cœur de la semaine entre les deux visages ; puis les trois pas du rituel en
une barre légère ; puis un seul bouton, en vue sans défiler dès 360 × 740. Sous la
carte : ce qui est nouveau (une phrase à lire, un cœur fini) s'il y en a ; puis « Per
voi, oggi », le percorso et les trois piliers. Les cœurs qui montent restent, dans les
marges, jamais derrière un mot.

### 4. Domanda, le cœur du produit

- **Répondre.** La question est le titre de la page. « Marco ha già risposto » se lit
  juste dessous. Une grande case, un verbe (« Sigilla la mia risposta »), une seule
  phrase pour dire que la réponse reste scellée. Clavier ouvert, l'écran se resserre :
  question, case et bouton restent en vue.
- **Attendre.** D'abord ce qui est fait (« La tua risposta è sigillata. »), ce qui va
  se passer, un geste (« Ti penso »). Puis la question, ma réponse, le voile de l'autre.
- **Découvrir.** Les deux moitiés se rejoignent et cachent la page une seconde ; elle a
  changé dessous. Puis, l'un après l'autre : les deux fils du soir se croisent, **la
  réponse de l'autre**, la mienne, ce qu'on peut en faire. Deux secondes et demie en
  tout, immédiat si le mouvement est réduit ou si l'on revient plus tard.
- **Finir.** « Stasera, insieme » : la flamme, le fil de plus dans le cœur, et le
  rendez-vous du lendemain, à l'heure du couple.

### 5. Noi

Les deux visages et les deux prénoms en tête. Le météo de chacun en une ligne ; le
mien s'ouvre d'un toucher. La semaine dans sa propre carte. Les projets fermés, avec
leur prochaine étape en vue. Trois dates, puis « Mostra tutte ». Rien n'est retiré :
tout est à un toucher. Les trois petits gestes sont les mêmes tuiles que sur Oggi.

### 6. Giochi, souvenirs, premiers pas, réglages

Giochi : la durée seule (« 5 min »), un titre avant la grille, des cartes Premium
lisibles avec leur cadenas. Archivio : les filtres sur une ligne qui défile. Ricordi
vide : une seule invitation. Codice : six cases qui se partagent la largeur de la page.
Privacy et Progetti : le même pied fixe. Le partenaire invité voit ses deux choix, « Ci
sto » et « Ne parliamo », côte à côte sous chaque projet. L'arche se fait plus petite
quand la place manque, pour que rien ne passe sous un bouton. La page web de
l'invitation a le visage de l'app. Réglages : même en-tête que partout.

### 7. Mouvements

Un fondu court entre les onglets, un glissement pour entrer dans une page, la feuille
qui monte, le bouton qui cède, la révélation par étapes. Tout sous 500 ms, sauf la
révélation et les cœurs ; tout par le moteur natif ; rien si le téléphone demande moins de
mouvement.

### 8. Italien

Une relecture de tous les textes : écrans, boutons, notifications, erreurs, états
vides. Un geste, un verbe (« Sigilla », « Elimina »). Neutre pour les deux personnes,
sans point d'exclamation. Un test garde ces règles (`lib/testi.test.ts`). À faire
relire par une personne de langue maternelle avant les stores.

## Approches

- **Refaire les écrans** : écarté, interdit par la demande et risqué.
- **Retoucher écran par écran, sans socle** : les écarts reviendraient.
- **Retenu : un socle commun, puis chaque écran l'un après l'autre**, avec les mêmes
  essais avant et après. La logique (états, brouillons, file d'attente, sondage) n'est
  pas touchée ; seuls le rendu et les textes changent.

## Comment on saura que c'est réussi

Aucune taille hors échelle ; aucun contraste de texte sous 4,5:1 ; à 320, 360 et 412
de large rien ne dépasse, clavier ouvert compris, texte agrandi compris (130 %) ;
toutes les zones à toucher à 44 px au moins ; tous les essais à deux partenaires et
toutes les suites de tests au vert ; aucune fonction disparue.
