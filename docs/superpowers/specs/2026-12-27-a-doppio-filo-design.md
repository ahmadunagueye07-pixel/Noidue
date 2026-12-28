# « A doppio filo », le cœur tissé à deux — design

Date : 27 décembre 2026. Validé par le porteur (« Oui go », puis « on laisse
comme ça le tissé, c'est tellement joli ») sur une esquisse à essayer ; tous les
choix techniques lui sont délégués.

## Intention

Le rituel du soir laisse une trace qui se voit : chaque semaine, les deux
partenaires tissent **un cœur**, un fil par personne et par soir. Le cœur ne se
finit qu'à deux, il est différent chaque semaine, et il raconte la semaine sans
rien compter.

## Ce que voit le couple

1. **Un fil par personne et par soir.** Le meteo lui donne sa couleur :
   sereno `#ddb765`, felice `#c4663b`, stanco `#e6b9b3`, piovoso `#7e8f6e`,
   tempestoso `#6e2434`.
2. **La réponse le fait traverser.** Meteo choisi, pas encore de réponse : le fil
   attend au bord. Réponse sans meteo : fil de lin, `#c8b197`.
3. **Quand les deux ont répondu**, les fils se croisent (dessus, dessous), puis
   la personne ouvre les réponses comme aujourd'hui.
4. **Le dimanche**, les deux derniers fils finissent le cœur ; le lundi, un
   nouveau commence.
5. **Il vit sur l'accueil**, dans une arche crème en haut de la carte du rituel :
   il respire, bat deux fois quand un « Ti penso » arrive, et le fil de l'autre
   traverse sous les yeux quand sa réponse arrive. Le toucher ouvre la semaine.
6. **Toucher un fil** ramène la soirée : date, meteo des deux, question, réponses.
7. **Un soir manqué** laisse un fil pâle `#efe2d1` : pas de points, pas de série
   perdue, pas de reproche. Les soirs d'avant le premier jour ne sont pas manqués.
8. **La collection** « I vostri cuori », un cœur par semaine, par mois ; après un
   an, 52 cœurs font une affiche. Le cœur d'une semaine et l'affiche ne portent
   que des couleurs, des prénoms et des dates, jamais une réponse.
9. **Le mercredi, « La frase a metà »** : chaque personne écrit une moitié de
   phrase sans voir l'autre. Les deux moitiés réunies font l'ourlet doré du cœur.
   La phrase a sa propre image, faite pour être envoyée, seulement quand on la
   demande depuis sa page ou sous le cœur de sa semaine.
10. **Le dimanche, « Il bollettino della domenica »** : la semaine racontée comme
    un bulletin météo. Jamais une note, jamais un reproche.

Sur l'accueil, le cœur **remplace les sept petites fenêtres**, qui disaient la
même chose. La flamme, les trois étapes, les jeux et Noi restent ; les animations
de cœur existantes ne changent pas.

## Approches

- **D'où viennent les cœurs.** (a) Une table de cœurs, écrite chaque dimanche ;
  (b) un calcul à la lecture depuis les meteo et le journal des soirées, déjà
  gardés. **Retenu : (b).** Rien à migrer, rien qui puisse se contredire, et les
  semaines passées ont leur cœur dès le premier jour.
- **La phrase à moitié.** (a) Une partie du moteur de jeux ; (b) une table à
  elle. **Retenu : (b).** Le moteur attend des manches et peut se rejouer ; ici
  une seule phrase par semaine, avec un début et une fin.
- **Les images à garder.** (a) Photographier le dessin du téléphone ; (b) les
  dessiner sur le serveur (`next/og`, déjà dans Next.js). **Retenu : (b).** Le
  résultat est le même sur tous les téléphones et se vérifie ici ; le téléphone
  ne fait que télécharger puis partager, comme pour un souvenir.
- **Le dessin.** Le serveur (images) et l'app partagent un même fichier pur,
  `filo.ts`, copié à l'identique ; un test échoue si les deux copies diffèrent.

## Règles

- **Le même cœur sur les deux téléphones** : à gauche les fils de la personne qui
  a ouvert l'espace, à droite ceux de la personne qui l'a rejointe
  (`couple.me.role`), jamais « moi » et « l'autre ».
- **Semaine** : du lundi au dimanche, à l'heure du couple. Un cœur est fini quand
  sa semaine est passée, ou dès que les deux fils du dimanche ont traversé.
- **Collection** : les semaines où au moins un fil a traversé, celles dont la
  phrase est entière, et la semaine en cours. Une semaine sans rien n'y laisse
  pas de cœur pâle.
- **Règle d'or** : la réponse, comme la moitié de phrase, du partenaire ne quitte
  le serveur que si la mienne est scellée. Qu'elle existe se dit déjà
  aujourd'hui (`hasAnswered`) ; ce qu'elle dit, jamais.
- **Ce soir ne se dévoile pas ailleurs que dans Domanda** : toucher le fil de ce
  soir avant d'avoir ouvert les réponses y conduit.
- **Frase a metà** : du mercredi, à l'heure du rituel, au dimanche soir ; un jour
  de tolérance pour un envoi parti avant minuit. 46 caractères par moitié. Qui
  commence change d'une semaine à l'autre, et la même amorce revient avec les
  rôles échangés. Jamais obligatoire : sans phrase, le cœur n'a pas d'ourlet,
  c'est tout. L'amorce est gardée avec la moitié : allonger la liste ne change
  pas une phrase commencée. 53 amorces, un nombre impair, pour que qui commence
  change bien chaque semaine.
- **Chacun découvre la phrase une fois**, sur son téléphone : avant, ni ses mots
  ni son ourlet ne se montrent (accueil, collection, page de la semaine).
- **Une phrase restée à moitié** quand la semaine finit ne se montre plus, sans
  un mot. Une moitié que notre police ne sait pas écrire (d'autres alphabets, des
  emoji) se lit dans l'app ; l'image, elle, ne dessine alors que le cœur.
- **Bulletin** : fonction pure, même texte pour les deux, seulement quand le cœur
  est fini. Les prévisions et le petit geste ne restent qu'une semaine.
- **Affiche** : les 52 derniers cœurs, ou les premiers et des places pâles.

## Écrans

- **Oggi** : l'arche et le cœur, avec le rond de chaque personne du côté de ses
  fils ; question, étapes et bouton inchangés. Dessous, une carte : le percorso,
  la flamme sur la même ligne ; puis, quand il y a lieu, « La frase a metà » et,
  du lundi au dimanche tant qu'il n'a pas été ouvert, le cœur de la semaine passée.
- **Domanda** : après ma réponse, le cœur prend la place de la petite arche de la
  question et mon fil traverse ; quand les réponses s'ouvrent, le dernier fil
  traverse. Fin de soirée sans fenêtres ; le dimanche, elle mène au cœur fini.
- **`/cuori/[week]`** : le cœur, sept jours à toucher, la soirée touchée, la
  phrase, le bulletin, « Tenetelo », « Condividi l'immagine ».
- **`/frase`** : j'écris ma moitié, j'attends l'autre, la phrase se découvre. Les
  phrases se gardent avec leur cœur, sans liste à part.
- **`/cuori`** : la collection par mois, et l'affiche. On y arrive par Noi, par
  « Tenetelo » et par la page d'une semaine.

## Hors périmètre

Aucun point, niveau ou classement ; aucune notification nouvelle le dimanche ;
pas d'impression par un service ; les réponses du soir ne vont jamais sur une
image.

## À relire par une personne italienne

Le nom « A doppio filo », les amorces de phrases, le bulletin.
