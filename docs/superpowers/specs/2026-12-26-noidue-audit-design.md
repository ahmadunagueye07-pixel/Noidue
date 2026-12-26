# Noidue — audit du 26 décembre 2026 : ce qui change, et comment

Demande du porteur : auditer l'app existante, corriger, améliorer, tester, puis
faire le bilan. Pas de reconstruction, pas de nouvelle technologie, identité
visuelle conservée.

## P0 — cassé ou bloquant

1. **Aucune limite de temps sur les appels** : une roue sans fin dans Giochi
   quand le serveur ne répond pas. → limite de temps, message avec « Riprova »,
   nouvelle tentative toute seule, dernière version gardée sur le téléphone.
2. **Neuf jeux sur dix n'ouvraient rien** (un message, puis plus rien) et
   « Casa dei sogni » attendait l'autre, pièce par pièce, sans jamais le
   prévenir. → un moteur de parties commun (ci-dessous).
3. **Rejoindre son partenaire** pouvait répondre « erreur 500 » et n'ouvrait
   pas l'écran de la personne qui attendait. → nouvel essai, notification,
   ouverture toute seule.
4. Liste de jeux vide = écran cassé ; écran en panne = app figée. → états
   vides, écran de secours.

## P1 — à deux, et l'accueil

- Le premier à répondre était invité à répondre encore ; une humeur choisie
  hors ligne pouvait remplacer la plus récente ; la file hors ligne pouvait
  perdre un envoi.
- Oggi : huit blocs au même niveau, le rituel en quatrième. → une carte
  centrale, un seul bouton, puis trois piliers.
- L'archive proposait « Rileggi » pour des soirs manqués.

## P2 — rituel, rétention, finitions

Fin de rituel, chemin de la semaine, histoire des soirées, défis plus variés,
questions moins répétitives, italien relu, tablette.

---

## Le moteur de parties

### Règle d'or, la même que Domanda

Chacun joue **toute sa part en secret, à son rythme**, sur son téléphone, puis
la scelle en une fois. Les deux parts s'ouvrent ensemble. Personne n'attend
devant une roue : on peut fermer, l'autre est prévenu.

Jamais de gagnant : le résultat est commun (« insieme, 7 su 10 ») et les
différences deviennent un sujet pour le soir.

### Les dix jeux

| Jeu | Part de chacun | Ce qui s'ouvre |
|---|---|---|
| Quanto mi conosci | 10 questions : 5 sur soi, 5 à deviner | combien devinées **ensemble** |
| Scegli tu | 10 choix rapides | choix communs, et ceux à expliquer |
| Casa dei sogni | 5 pièces, 3 choix | pièce par pièce, où l'on se rencontre |
| Parole dolci | 3 mots | les 6 mots |
| Il complimento | un texte | les deux textes |
| Disegna il tuo partner | un dessin au doigt | les deux portraits |
| Due verità e una bugia | 3 phrases, puis trouver le mensonge | le mensonge, après avoir deviné |
| Desideri (Premium) | 3 souhaits, puis en choisir un de l'autre | les 6, et les deux choisis |
| Ricordi a sorpresa | un seul téléphone : 5 cartes à se raconter | — |
| Sfida serale (Premium) | un seul téléphone : 5 cartes, minuteur | — |

### Données (ajouts seuls)

- `GameSession.deck` (JSON, nul avant ce jour) : les contenus tirés, par
  identifiant ; `GameSession.seenBy` : qui a découvert le résultat.
- `GamePick.text` : mots, phrases ou traits du dessin.
- Les identifiants de contenu ne sont **jamais** réutilisés ni supprimés.
- Les anciennes parties de Casa (sans `deck`) restent en base, hors des listes.

### Serveur

- `POST /api/couple/games/partite` `{gameId}` : la partie ouverte, ou une neuve.
- `GET  /api/couple/games/partite/:id`.
- `POST /api/couple/games/partite/:id/parte` : ma part entière, scellée. La
  renvoyer ne change rien (réseau lent, double appui).
- `POST /api/couple/games/partite/:id/scelta` : le second temps (mensonge,
  souhait).
- `POST /api/couple/games/partite/:id/vista` : j'ai vu le résultat.
- Un verrou par partie : deux envois à la même seconde donnent une seule fin de
  partie et une seule notification.
- Notifications « tocca a te » et « ora si scopre » ; jamais le nom d'un jeu
  Torrido sur un écran verrouillé.
- Tirage : d'abord ce que ce couple a le moins vu.

Les anciennes routes `casa`, `casa/pick` et `played` disparaissent avec les
écrans qui les appelaient.

---

## L'accueil : une carte, un geste

Avant : huit blocs de même poids, deux boutons pour la même action, celui du
rituel sous la barre d'onglets sur un petit téléphone. Après, trois blocs.

### 1. Le rituel, en premier et en grand

Une seule carte bordeaux : un titre, une phrase, trois petites fenêtres (meteo,
domanda, gioco) qui s'allument, et **un seul bouton** pour la prochaine chose à
faire. Il est visible sans faire défiler dès 360 × 640.

| Moment | Titre | Bouton |
|---|---|---|
| Journée, meteo pas choisi | « Stasera alle 20:30, una domanda per voi due. » | Scegli il tuo meteo |
| Journée, meteo choisi | le même | aucun : tout est prêt |
| Soir, rien de fait | la question | Inizia il rituale |
| Soir, meteo choisi | la question | Rispondi alla domanda |
| J'ai répondu, pas l'autre | « La tua risposta è sigillata. » | Manda un « Ti penso » |
| Réponse gardée hors ligne | « La tua risposta è al sicuro. » | aucun : elle part seule |
| Les deux ont répondu | « Le vostre risposte sono pronte. » | Scoprite le risposte |
| Réponses lues | « Anche stasera, insieme. » | Scegliete un gioco |
| Jeu joué | « Per stasera è tutto. » | Rileggete le risposte |

Le jeu reste facultatif (« se vi va ») : le rituel est accompli dès que les deux
réponses sont ouvertes.

### 2. « Le vostre serate »

Sept fenêtres, du lundi au dimanche : allumée quand les deux ont répondu. Une
soirée manquée reste éteinte, sans rouge ni reproche. La flamme au-dessus, le
parcours de la semaine en dessous. Toucher les fenêtres ouvre l'histoire.

### 3. Les trois piliers

Trois lignes dans une seule carte, dans l'ordre des onglets :

- **Ascoltarsi** (connexion) : le meteo des deux.
- **Giocare** (complicité) : la partie qui m'attend, sinon la sfida.
- **Costruire** (construction à deux) : la date la plus proche, sinon les projets.

Quand le meteo de l'autre est bas, une carte « Un piccolo gesto per Marco »
apparaît juste sous le rituel, avec les trois petits gestes. Le reste du temps
ils sont là où l'on s'en sert : le cœur en haut d'Oggi, « Una domanda dolce »
dans Domanda, les jeux dans Giochi.

Rien n'est retiré : météo, flamme, question, rituel, gestes, parcours et comptes
à rebours sont tous encore à une touche d'Oggi.

### La découverte

Quand les deux ont répondu, les réponses ne s'ouvrent plus toutes seules : une
invitation (« Scoprite le risposte »), puis les deux ensemble. La soirée se
termine sur une carte calme : la fenêtre du soir s'allume, la flamme, et parfois
une phrase (7, 30, 100 soirées). Ni points, ni classement, ni score entre eux.

---

## Deux téléphones, un seul espace

Constat des essais à deux téléphones ouverts : chaque fonction marchait seule,
mais pas toujours quand les deux personnes agissent en même temps, ou quand une
réponse du serveur se perd en route.

### L'app ouverte suit l'autre, sans notification

Les notifications peuvent être refusées, en retard ou coupées. L'app ne compte
donc pas dessus :

- l'espace (`couple`) et la soirée (`today`) se relisent toutes les 15 secondes
  tant que les onglets sont à l'écran ; Giochi aussi, quand il est ouvert ; les
  souvenirs toutes les minutes dans Noi. Rien en arrière-plan ;
- un onglet qui s'ouvre relit tout de suite ce qui a plus d'une seconde ;
- la réponse du serveur à une action l'emporte toujours : une lecture partie
  avant elle est abandonnée (`settle`) ;
- ce qui attendait le réseau part **avant** de relire la soirée
  (`sendWaiting`) : une humeur choisie hors ligne ne revient jamais en arrière.

Si l'usage grandit, un service temps réel (Ably, conseillé par le starter)
remplacera ces relectures.

### Une réponse perdue n'ajoute rien deux fois

Une date, un projet, une étape, de l'argent ou une note du jardin part avec une
marque (`clientId`). Le même contenu renvoyé dans les 10 minutes garde sa marque
jusqu'à ce qu'il arrive ; le serveur l'inscrit dans `ClientWrite`, dans la même
transaction que l'ajout, et ne compte qu'une fois. Le droit d'écrire est vérifié
**avant** la marque, et la réponse ne relit que l'espace actuel de la personne.
Les marques sont effacées après deux jours.

« Quitter » et « supprimer le compte » ne se marquent pas : l'app demande au
serveur si c'est déjà fait (`ACCOUNT_GONE` pour un compte effacé).

### Au même instant

- Quitter et supprimer verrouillent d'abord l'espace : l'un attend l'autre,
  aucun ne bloque l'autre. Un conflit de base de données est rejoué.
- Écrire dans un espace qui disparaît répond `NO_COUPLE` ou `NOT_FOUND`, jamais
  une erreur technique.
- Chaque feuille (projet, étape, fonds, histoire, date) n'envoie que ce que la
  personne a changé depuis son ouverture : l'autre garde ses propres changements.
- Un espace effacé ne laisse rien sur le téléphone : ni file, ni brouillon, ni
  soirée affichée à la personne suivante.

---

## Noi, les rappels, les cœurs

- **Noi** se lit de haut en bas : vous deux (météo, semaine), ce que vous
  construisez (projets, dates), vos souvenirs (soirées, photos), puis un espace
  à soi (jardin, cycle).
- **Rappels** : une dizaine de formules pour la question du soir ; un seul
  rappel, à 22:30, pour qui n'a pas répondu, et rien après 23:30. Après sept
  jours sans signe, l'appel devient hebdomadaire ; après trente, il s'arrête.
- **Cœurs, « la dolce metà »** : « Ti penso » part du bouton et arrive sur le
  téléphone de l'autre, même sans notification ; deux moitiés se rejoignent
  quand les réponses s'ouvrent ; de petits cœurs montent derrière les écrans.
  Dessinés pour Noidue, sans dépendance de plus, et remplacés par des mots quand
  le téléphone demande moins d'animations.
- **Tablette** : même largeur de lecture, barre d'onglets flottante.
