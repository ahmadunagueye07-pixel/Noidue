# Noidue — rapport d'audit du 26 décembre 2026

Ce rapport suit l'ordre que vous avez demandé : les problèmes trouvés, les
corrections, les fichiers modifiés, les tests et leurs résultats, ce qui reste à
vérifier, et ce qu'on peut encore améliorer.

**En bref.** Rien n'a été reconstruit : même architecture, même identité
visuelle, aucune technologie ajoutée. 37 problèmes trouvés, 37 corrigés dans le
code. Les dix jeux se jouent maintenant à deux, l'accueil tourne autour du
rituel, et les deux téléphones restent d'accord même quand le réseau est mauvais.
Il reste à essayer sur un vrai téléphone ce que je ne peux pas essayer ici (§ 6).

---

## 1. Les problèmes trouvés

« Reproduit » veut dire que j'ai fait apparaître le problème avant de le
corriger. « Lu » veut dire que je l'ai vu dans le code, sans l'avoir provoqué.

### P0 — cassé ou bloquant

| N° | Ce qui se passait | Pourquoi | Preuve |
|---|---|---|---|
| 1 | **Jeux : la roue tourne sans fin** | aucune limite de temps : si la réponse du serveur se perd, l'app l'attend pour toujours | reproduit |
| 2 | **« Casa dei sogni » attend l'autre sans fin** | l'autre n'était jamais prévenu que c'était son tour | reproduit |
| 3 | **Neuf jeux sur dix n'ouvrent rien** | après « Buon gioco, a voi due. », aucun écran de jeu n'existait | reproduit |
| 4 | Seul dans l'espace, Domanda et Giochi affichent une erreur | l'attente du partenaire était traitée comme une panne | reproduit |
| 5 | Rejoindre son partenaire répond parfois « erreur 500 » | plusieurs couples au même moment se bloquaient dans la base | reproduit |
| 6 | L'autre rejoint, et rien ne bouge chez la personne qui a invité | ni notification, ni ouverture de l'écran d'attente | reproduit |
| 7 | Sur réseau lent, les réponses du soir ne s'ouvrent jamais | chaque nouvelle demande annulait la précédente | reproduit |
| 8 | Changer de compte pendant une mise à jour efface la nouvelle session | l'ancienne réponse arrivait après la nouvelle connexion | reproduit par un test |
| 9 | Sans réseau, l'app s'ouvre presque vide | rien n'était gardé sur le téléphone, alors que le bandeau le disait | lu |
| 10 | Une liste de jeux vide ou un écran en panne fige l'app | aucun état vide, aucun écran de secours | lu |
| 11 | La roue « tirer pour rafraîchir » réapparaît sans arrêt | elle suivait les mises à jour automatiques | lu |

**Le blocage que vous avez vu dans les jeux :** le serveur n'était pas en cause
(il répondait en 1,8 seconde au réveil, puis en 0,2 seconde). J'ai trouvé deux
blocages possibles, les n° 1 et 2. Je ne peux pas savoir lequel des deux vous
avez eu ; les deux sont corrigés.

### P1 — à deux, et l'accueil

| N° | Ce qui se passait | Preuve |
|---|---|---|
| 1 | La première personne à répondre était invitée à répondre encore, alors que tout était ouvert | reproduit |
| 2 | Une humeur choisie sans réseau puis changée revenait à l'ancienne | reproduit |
| 3 | La file d'attente hors ligne pouvait perdre un envoi | reproduit par un test |
| 4 | L'archive proposait « Rileggi » pour des soirs manqués | reproduit |
| 5 | Oggi : huit blocs au même niveau, le rituel en quatrième, son bouton caché sur un petit téléphone | reproduit |
| 6 | Domanda restait blanche pendant le chargement | lu |
| 7 | Giochi et Noi promettaient une mise à jour ou une version gardée qui n'existait pas | lu |
| 8 | Sur Android, le clavier pouvait cacher ce qu'on écrit | lu |
| 9 | Erreur technique quand les deux partent, suppriment ou écrivent à la même seconde | reproduit |
| 10 | Après une coupure, retoucher le bouton ajoutait une date deux fois | reproduit |
| 11 | Ce qu'on tapait dans un projet s'effaçait quand l'autre le modifiait | lu |
| 12 | Après une coupure, « quitter » ou « supprimer » laissait sur une question déjà réglée | reproduit |
| 13 | À deux sur le même projet, l'un effaçait le changement de l'autre | lu |
| 14 | Sans notification, l'app ouverte ne montrait pas ce que l'autre venait de faire | reproduit |
| 15 | Au retour du réseau, l'humeur choisie revenait en arrière jusqu'à 30 secondes | reproduit |
| 16 | Une lecture déjà partie pouvait remettre l'ancien état | reproduit par un test |
| 17 | L'ancienne soirée pouvait s'afficher un instant à un nouveau partenaire | reproduit |

### P2 — rituel, envie de revenir, finitions

1. Une fin de rituel sans relief ; la progression et l'histoire peu visibles.
2. Des répétitions : 141 questions sur 360 commençaient par « Qual è », 3
   questions douces, 8 défis, toujours les 3 mêmes pièces dans Casa dei sogni.
3. Des phrases italiennes accordées au masculin, ou mêlant « tu » et « voi ».
4. Des écrans mal calés sur tablette.
5. La météo en double, et pas de fil entre les trois piliers.
6. Le même texte de rappel chaque soir, sans pause pour un couple absent.
7. Les réglages promettaient de marcher sans réseau : c'était faux.
8. Une page « I vostri progetti » vide, sans idée pour commencer.
9. Deux alertes de sécurité dans des composants externes, et une autorisation
   Android inutile (« afficher par-dessus les autres apps »).

---

## 2. Les corrections réalisées

### Les jeux
- **Un seul moteur pour les dix jeux.** Chacun joue toute sa part en secret, à
  son rythme, puis la scelle ; les deux parts s'ouvrent ensemble. On peut fermer
  l'app au milieu et reprendre au même endroit.
- « Partite aperte » dit à qui c'est le tour, et l'autre est prévenu.
- Jamais de gagnant : le résultat est commun (« Insieme ne avete indovinate 7 su
  10 »), et les différences deviennent un sujet de conversation.
- « Desideri » et « Sfida serale » sont construits, mais fermés jusqu'à
  l'abonnement (tranche 7).

### Les chargements et les pannes
- Une lecture s'arrête après 10 secondes, un envoi après 20 (une minute pour
  télécharger ses souvenirs ou supprimer son compte), avec un message clair et
  « Riprova ».
- L'app s'ouvre sur sa dernière version, même sans réseau, et le dit.
- Un état vide pour chaque liste, et un écran de secours si une page plante.

### L'accueil et le rituel
- **Une carte centrale, un seul bouton** : la prochaine chose à faire. Il est
  visible sans faire défiler, même sur un petit écran (vérifié à 360 × 640).
- Quand les deux ont répondu, une invitation (« Scoprite le risposte »), puis les
  deux réponses ensemble, et une fin calme : la fenêtre du soir s'allume.
- « Le vostre serate » : la semaine, la flamme et le parcours. L'histoire des
  soirées est à une touche.
- Trois lignes pour vos trois piliers : **Ascoltarsi, Giocare, Costruire**.

### À deux
- L'app ouverte suit l'autre toute seule, en une quinzaine de secondes, et tout
  de suite quand on ouvre un onglet. Elle ne dépend plus des notifications.
- Une réponse perdue en route n'ajoute rien deux fois : dates, projets, étapes,
  argent, notes.
- Deux gestes à la même seconde ne donnent plus d'erreur.
- Chaque feuille n'envoie que ce que la personne a changé.
- **La règle d'or tient :** la réponse de l'autre ne quitte jamais le serveur
  tant que vous n'avez pas scellé la vôtre.

### L'envie de revenir, sans gamification
- Les 360 questions sont mieux réparties, et aucune ne revient avant que toutes
  soient passées. 24 questions douces, 26 défis de la semaine, 15 pièces dans
  Casa dei sogni.
- Une dizaine de textes de rappel. Un seul rappel à 22 h 30, rien après 23 h 30.
  Après 7 jours sans signe, l'appel devient hebdomadaire ; après 30, il s'arrête.
- De petites phrases à 7, 30, 100 soirées. Ni points, ni classement, ni score
  entre vous.
- **Les cœurs que vous avez demandés :** « Ti penso » part du bouton et arrive
  chez l'autre, même sans notification ; deux moitiés se rejoignent quand vos
  réponses s'ouvrent ; de petits cœurs montent derrière les écrans. Ils
  s'arrêtent si le téléphone demande moins d'animations.

### L'italien et la finition
- Toute l'interface, les parcours, les jeux et les notifications sont relus :
  un italien neutre, au « tu » pour une personne et au « voi » pour le couple.
- Onze phrases ont encore changé après la construction des apps, dont un vrai
  contresens (« finché le tazze sono vuote ») et une maladresse culturelle : en
  Italie, on ne trinque pas avec de l'eau, cela porte malheur. Ces textes
  viennent du serveur : rien à réinstaller.
- Tablette, prénoms longs, dates entières, petits écrans : chaque page est
  revue à quatre tailles.

### Ce qui a été retiré ou déplacé, et pourquoi
- **Les anciennes cartes d'Oggi** : leur contenu est toujours là, dans la carte
  centrale, « Le vostre serate » et les trois piliers.
- **L'ordre de Noi** : vous deux, ce que vous construisez, vos souvenirs, puis
  votre espace à vous.
- **Trois adresses du serveur** qui ne servaient qu'aux anciens jeux, remplacées
  par le moteur commun. Conséquence : « Casa dei sogni » ne marche plus dans vos
  anciennes apps de test. Il faut installer les nouvelles.
- **Quatre mises à jour de la base de données**, qui ne font qu'ajouter. Aucune
  ligne existante n'est modifiée. Les anciennes parties de Casa restent en base
  sans s'afficher.

---

## 3. Les fichiers modifiés

200 fichiers entre le début de l'audit et la version livrée, sans compter ce
rapport : 61 ajoutés, 133 modifiés, 5 supprimés, 1 déplacé.

| Partie | Fichiers | Les principaux |
|---|---|---|
| L'app | 89 | `src/app/(tabs)/` (les quatre onglets), `src/app/gioco/`, `src/components/` (`rituale`, `partita`, `giochi`, `noi`, `cuori`), `src/api/`, `src/offline/queue.ts`, `src/state/` |
| Le serveur | 43 | `frontend/src/lib/server/noidue/` (`partite`, `couple`, `couple-route`, `account`, `ritual`, `push`, `rhythm`, `once`), `frontend/src/app/api/couple/` |
| Les tests | 52 | à côté de chaque fichier testé |
| Les contenus | 4 | questions, jeux, ciels, projets (`frontend/content/`) |
| La base de données | 4 | 3 migrations et le schéma (la quatrième, « Le vostre date », date de juste avant l'audit) |
| La documentation | 4 | guide, feuille de route, document technique |
| Les réglages | 4 | versions des composants, autorisations Android |

La liste complète est à la fin de ce rapport.

---

## 4. Les tests et leurs résultats

Tous les essais ci-dessous sont passés sur la version livrée. Après les
dernières corrections de textes, j'ai relancé tous les tests automatiques et tous
les essais en ligne.

| Ce que vous avez demandé de vérifier | Comment | Résultat |
|---|---|---|
| Inscription et connexion | parcours complet à quatre tailles d'écran, avec la connexion de test ; Apple et Google par tests automatiques seulement | ✅, sauf Apple et Google : à essayer avec vos comptes |
| Créer ou rejoindre un couple | cinq couples qui se forment à la même seconde, sur le serveur en ligne | ✅ |
| Le rituel et les réponses des deux | deux téléphones simulés, et le scénario complet en ligne | ✅ |
| La règle d'or | un partenaire, puis un autre couple, essaient de lire une réponse scellée | ✅ rien ne sort |
| La synchronisation | deux téléphones ouverts, sans aucune notification | ✅ 11 sur 11 |
| La météo des émotions | choisie, changée, hors ligne puis en ligne | ✅ |
| Les dix jeux | chacun joué en entier à deux, fermé au milieu, repris, rejoué. « Desideri » et « Sfida serale » : ouverts à la main dans ma base d'essai, car l'abonnement n'existe pas encore | ✅ 90 sur 90 |
| Les défis de la semaine | cochés, comptés, renouvelés | ✅ |
| Les projets, les dates, l'épargne | ajoutés, modifiés à deux en même temps, renvoyés après une coupure | ✅ |
| La navigation | chaque écran à 320, 360, 412 et 820 points de large | ✅ 644 sur 644 |
| Les erreurs réseau | coupure, lenteur, panne du serveur, réponse perdue | ✅ 63 sur 63 |
| Les régressions | 1 550 tests automatiques (1 121 côté serveur, 429 côté app) | ✅ |

Et aussi :
- **996 vérifications dans un navigateur**, dont tous les parcours à deux
  téléphones simulés (les 644 ci-dessus en font partie) ;
- **2 964 demandes simultanées** sur le serveur : aucune erreur, aucun état faux
  (17 erreurs sur 1 976 demandes avant la correction) ;
- **sur le serveur de test en ligne** : 101 vérifications sur 101 pour le
  scénario à deux, 41 sur 41 pour les photos de profil. Refait après la dernière
  phrase corrigée : 100 sur 100, car il était plus de 20 h 30 en Italie, et on ne
  peut plus alors changer l'heure du rituel pour le soir même ;
- **sécurité** : aucune faille exploitable trouvée dans ce qui a changé. J'ai
  cherché 18 clés secrètes dans le code de l'app, exporté ici depuis la même
  version : aucune n'y est. J'ai aussi cherché 22 clés et mots de passe dans tout
  ce qui a été envoyé sur GitHub (380 envois) : aucun n'y est ;
- les vérifications automatiques de GitHub sont au vert.

---

## 5. Les deux apps de test

Deux apps Android à installer sur le même téléphone : « Noidue » pour vous,
« Noidue 2 » pour jouer le partenaire. Les liens sont dans mon message, pas ici,
car ce dépôt est public. Ils marchent jusqu'au 9 janvier 2027.

**Vérifié**, dans les journaux de construction :
- aucune erreur, et les 20 contrôles d'Expo au vert ;
- la même signature que vos apps actuelles : elles s'installent par-dessus, sans
  désinstaller ;
- les autorisations inutiles ont disparu : micro, « afficher par-dessus les autres
  apps », lecture de toute la galerie.

**Pas vérifié** : les fichiers eux-mêmes, car le site de téléchargement n'est pas
accessible d'ici, et l'installation sur un vrai téléphone.

---

## 6. Ce qui reste à vérifier ou à régler

**À essayer sur votre téléphone, car je ne peux pas le faire ici :**
- le **clavier Android** : il ne doit plus cacher ce que vous écrivez (code
  d'invitation, prénom du partenaire, projets, réponse du soir) ;
- le **dessin au doigt** dans « Disegna il tuo partner » ;
- les **vibrations** et la **fluidité des cœurs** ;
- deux vrais téléphones ensemble. Tout ce qui est « à deux » a été essayé avec
  deux téléphones simulés et avec le serveur en ligne, jamais avec deux appareils.

**À régler avant d'inviter de vrais couples :**
1. **Ne donnez pas l'app de test actuelle à de vrais couples.** Sa connexion de
   test ouvre un compte par prénom : deux « Giulia » de deux couples différents
   auraient le même compte. Il faut d'abord activer la connexion Google.
2. **Les notifications ne marchent pas encore dans l'app de test** : il manque
   votre projet Firebase (gratuit). Sans rappel du soir, on ne peut pas mesurer
   si les couples reviennent.
3. **La relecture par une personne de langue maternelle italienne** : les 360
   questions, les jeux et les textes sont écrits et relus par moi, pas encore par
   un natif.
4. **iPhone** : rien n'a pu être essayé, faute de compte Apple Developer. Relier
   un iPhone à un Android n'a donc jamais été essayé non plus.
5. **Le dépôt GitHub est public.** Tout le monde peut lire le code, la feuille de
   route et les prix. Pour le rendre privé : GitHub → le dépôt Noidue → Settings →
   General → tout en bas, « Danger Zone » → « Change repository visibility » →
   « Make private ». Le serveur de test et les apps continuent de marcher.

**Limites connues :**
- Sur un an simulé, les 360 soirs ont 360 questions différentes. Mais certains
  thèmes de parcours n'ont plus de question inédite à partir du huitième mois, au
  plus tôt ; l'app pioche alors dans les autres thèmes.
- « Desideri » et « Sfida serale » ne peuvent pas s'ouvrir avant l'abonnement.
- Il reste 11 alertes de sécurité faibles ou moyennes dans des outils de
  construction ou du code non utilisé. Je ne les ai pas touchées, pour éviter des
  changements de composants inutiles.

---

## 7. Les améliorations à envisager

- **Une mise à jour instantanée.** L'app ouverte interroge le serveur toutes les
  15 secondes : c'est suffisant pour une bêta. Si les couples deviennent
  nombreux, un service temps réel (Ably, conseillé par le starter) sera plus
  rapide et plus léger.
- **L'accord des deux pour les jeux Torridi.** Le cahier demande que ces jeux ne
  s'ouvrent que si les deux le choisissent. Aujourd'hui, seule une phrase le
  rappelle : à construire avec l'abonnement.
- **Ce que nous apprend NousCouple** : dans une page à part, privée, pour que cette
  analyse ne soit pas lisible par tous sur GitHub.

---

## 8. Ce que je corrige de mes messages précédents

- J'avais dit que la file d'attente hors ligne était solide. C'était faux à ce
  moment-là : elle pouvait perdre un envoi, et une ancienne humeur pouvait
  remplacer la nouvelle. Les deux sont corrigés et testés.
- J'avais dit que vos anciennes données étaient intactes sur le serveur de test.
  Ce que je sais : les mises à jour n'ont fait qu'ajouter, et les fichiers de vos
  essais du 21 décembre sont toujours là. Je n'ai pas relu vos données une à une.
- J'avais dit que créer ou rejoindre un espace marchait sans erreur. C'est vrai
  dans mes essais, y compris avec cinq couples à la même seconde. Mais je n'ai
  jamais relié deux vrais téléphones.
- J'avais parlé de 27 clés cherchées sur GitHub. J'en ai cherché 22 ; les 5 autres
  étaient des adresses locales, sans intérêt.
- Les vérifications de GitHub ont été au rouge pendant une partie de l'audit, à
  cause des deux alertes de sécurité du P2 n° 9. Elles sont au vert depuis.

---

## 9. La suite, le 27 décembre : « A doppio filo », le cœur tissé à deux

**Ce qui a été ajouté** (votre « Oui go » du 27 décembre). Chaque soir, un fil par
personne, à la couleur de sa météo ; répondre le fait traverser le cœur de la
semaine. Le dimanche, le cœur est fini et « Il bollettino della domenica » raconte
la semaine. « I vostri cuori » les garde tous, avec une image par semaine et une
affiche des 52 derniers. Le mercredi, « La frase a metà » : une moitié de phrase
chacun, sans voir l'autre, et l'ourlet du cœur devient doré.

**Ce qui a été retiré :** les sept petites fenêtres de l'accueil, que le cœur
remplace. Rien d'autre.

**La base de données :** une table de plus, pour les moitiés de phrase. Aucune
donnée existante n'est changée. Les cœurs ne sont pas enregistrés : ils se
calculent à partir de vos humeurs et de vos soirées, donc vos semaines passées en
ont déjà un.

### Problèmes trouvés, tous corrigés

| N° | Ce qui se passait | Preuve |
|---|---|---|
| 1 | La page d'une semaine passée était ouverte quand le partenaire répondait : de retour sur l'accueil, son fil avait déjà traversé, sans se montrer | reproduit |
| 2 | Le dimanche, le cœur qui arrivait dans la collection était celui d'avant les dernières réponses | reproduit |
| 3 | La page de la phrase, ouverte par une notification après plusieurs jours sans l'app, restait grise sans fin. Elle mène maintenant à la connexion, ou à l'espace fermé | reproduit |
| 4 | Le dimanche à minuit, page ouverte, un fil disparaissait un instant puis retraversait | reproduit |
| 5 | Sur un petit téléphone, une question longue ou un prénom long poussait le bouton du rituel sous la barre du bas | reproduit |
| 6 | Sur iPhone, enregistrer une image (un souvenir aussi) aurait fermé l'app : il manquait la phrase d'autorisation demandée par Apple | lu |

### Les essais

| Quoi | Résultat |
|---|---|
| Tests automatiques : 1 231 côté serveur, 531 côté app | ✅ 1 762 |
| À l'écran, dans un navigateur : deux téléphones simulés, cinq largeurs, mercredi, dimanche, minuit, réseau coupé ou lent, serveur en panne, mouvement réduit | ✅ 1 534 sur 1 534 |
| Erreurs mises exprès dans le code du cœur, pour voir si les tests les repèrent | ✅ 44 sur 44 |
| Les deux partenaires qui font la même chose au même instant | ✅ 2 228 demandes, aucune erreur |
| Vingt couples qui scellent leurs deux moitiés à la même seconde | ✅ toujours un début et une fin |
| Serveur de test en ligne : vie à deux, photos de profil, cœur tissé | ✅ 172 sur 172 |
| La règle d'or : la réponse et la moitié de phrase de l'autre, avant que la mienne soit scellée | ✅ rien ne sort, ni sur le cœur, ni dans l'export, ni dans une image |
| Relecture de sécurité | ✅ aucune faille exploitable trouvée |
| Clés secrètes cherchées dans l'app, et dans tout ce qui a été envoyé sur GitHub | ✅ aucune |
| Les deux apps Android du 27 décembre : journaux de construction, contrôles d'Expo, signature | ✅ aucune erreur, 20 sur 20, même signature que les précédentes |

Les images sont dessinées par le serveur. En ligne : 0,3 seconde pour une semaine,
0,7 pour une phrase, 0,8 pour l'affiche d'un premier cœur. L'affiche d'une année
entière n'a pu être mesurée qu'ici : 6,6 secondes.

### Pas encore vérifié

- **Un vrai téléphone.** Le dessin du cœur, sa fluidité et le menu de partage ont
  été vérifiés dans un navigateur et en lisant le code des composants, jamais sur
  un appareil Android ou iPhone.
- **L'italien.** Le nom « A doppio filo », les 53 débuts de phrases et le bulletin
  du dimanche sont à relire par une personne de langue maternelle italienne.

---

## 10. La suite, le 28 décembre : l'administration

**Ce qui a été ajouté** (votre « Oui go, construis l'administration » du 27
décembre). Un espace web privé, sur ordinateur et sur téléphone, en français et en
italien : les 15 états de la maquette 09. On y entre en deux étapes ; on y voit si
les couples reviennent, si quelque chose est cassé, et on y crée les codes Premium
des couples testeurs. Dans l'app : « Hai un codice? », et un compte anonyme des
arrêts brusques. Mode d'emploi : [GUIDE.md](GUIDE.md), § 3.

**Ce qui a été retiré :** rien.

**La base de données :** neuf tables de plus, et une colonne facultative. Aucune
donnée existante n'est changée.

**Le critère de sortie de la feuille de route** : « aucun écran ne permet de lire le
contenu d'un couple ». Les pages ne reçoivent que des nombres. Un essai automatique
remplit une base de réponses, de prénoms et de notes, ouvre chaque page, et vérifie
que rien de tout cela n'y est.

### Problèmes trouvés, tous corrigés

| N° | Ce qui se passait | Preuve |
|---|---|---|
| 1 | **Sécurité.** Effacer votre compte dans l'app effaçait aussi votre clé à 6 chiffres : votre compte Google seul aurait alors suffi pour en choisir une autre et entrer | reproduit |
| 2 | Un code à 6 chiffres juste, mais déjà utilisé, était dit « incorrect ». La page dit maintenant d'attendre le suivant | reproduit |
| 3 | Deux codes envoyés au même instant : le second lisait « Trop d'essais » à tort | reproduit |
| 4 | Le jour du changement d'heure, la fin de la journée était calculée quatre heures trop tard | reproduit |
| 5 | Une réduction de 95 % devenait 90 % sans le dire | reproduit |
| 6 | Quand les deux partenaires tapaient le même code Premium, le second lisait « déjà utilisé » au lieu de la bonne nouvelle | reproduit |
| 7 | Une batterie vide, l'app à l'écran, comptait comme un plantage | reproduit |
| 8 | Des dates italiennes avec le mauvais article (« al 8 marzo » au lieu de « all'8 marzo »), aussi dans trois phrases qui existaient déjà | reproduit |
| 9 | Avec « Réduire les animations », un interrupteur glissait encore | reproduit |
| 10 | Sur le serveur de test seulement : le lien d'invitation à partager menait à « localhost », une adresse qui ne marche sur aucun téléphone. Il manquait un réglage | lu dans les réglages, corrigé, contrôlé en ligne |

### Les essais

| Quoi | Résultat |
|---|---|
| Tests automatiques : 1 649 côté serveur, 568 côté app | ✅ 2 217 |
| « Fautes exprès » : 98 erreurs glissées une à une dans le code, pour vérifier que les tests les voient | ✅ 98 vues sur 98 ; 7 ne l'étaient pas au premier passage, les tests ont été renforcés |
| L'administration dans un navigateur, sur la version construite : la porte, les pages, les formulaires, le clavier seul, la panne, le mouvement réduit, jusqu'à 320 points de large | ✅ 204 sur 204 |
| L'app dans un navigateur : le code Premium, ses refus, le clavier, les jeux voisins | ✅ 198 sur 198 |
| Les 15 états comparés à la maquette, sur ordinateur et sur téléphone, dans les deux langues | ✅ |
| Le calcul des 6 chiffres et le chiffrement des avertissements, sur les exemples officiels de leurs normes | ✅ |
| La signature d'un avertissement, contre le vrai service de Google | ✅ acceptée ; abîmée exprès, elle est refusée |
| Relecture de sécurité | 1 faille trouvée (n° 1), corrigée |
| L'administration sur le serveur de test en ligne : la porte et ses refus, une première entrée, toutes les pages, un code Premium tapé par les deux au même instant, un coupon, un arrêt brusque qui devient une alerte à l'heure de Rome, et 30 mots, prénoms et identifiants d'un couple cherchés dans les pages (aucun trouvé) | ✅ 144 sur 144 |
| L'app sur le serveur de test, après cette mise à jour : vie à deux, photos de profil, cœur tissé (sans ses essais du dimanche, qui passaient le 27) | ✅ 160 sur 160 |
| Clés secrètes cherchées dans la nouvelle app, et dans tout ce qui a été envoyé sur GitHub | ✅ aucune |
| Les deux apps Android du 28 décembre : journaux de construction, contrôles d'Expo, signature | ✅ aucune erreur, 20 sur 20, même signature que les précédentes |

La relecture finale a été faite par moi-même : même auteur, donc moins sûre qu'un
regard neuf.

### Pas encore vérifié

- **Un vrai téléphone.** L'arrivée d'un avertissement, l'installation de la page sur
  l'écran d'accueil d'un iPhone, et le compte des arrêts brusques n'ont été essayés
  que par des tests ou dans un navigateur.
- **Ce qui attend vos comptes** : entrer avec Google (Google Cloud), et l'alerte par
  e-mail (Resend).
- **L'italien** de l'administration, à relire comme le reste.

---

## Annexe — tous les fichiers

Sans mention : fichier modifié.

### L'app (89)

- `mobile/src/api/client.ts`
- `mobile/src/api/couple-hooks.ts`
- `mobile/src/api/goodbye.ts` (ajouté)
- `mobile/src/api/hooks.ts`
- `mobile/src/api/memory-hooks.ts`
- `mobile/src/api/photo-hooks.ts`
- `mobile/src/api/retry.ts` (ajouté)
- `mobile/src/api/send-mark.ts` (ajouté)
- `mobile/src/api/settings-hooks.ts`
- `mobile/src/api/settle.ts` (ajouté)
- `mobile/src/api/types.ts`
- `mobile/src/app/(tabs)/_layout.tsx`
- `mobile/src/app/(tabs)/domanda.tsx`
- `mobile/src/app/(tabs)/giochi.tsx`
- `mobile/src/app/(tabs)/noi.tsx`
- `mobile/src/app/(tabs)/oggi.tsx`
- `mobile/src/app/_layout.tsx`
- `mobile/src/app/domanda/[day].tsx`
- `mobile/src/app/domanda/archivio.tsx`
- `mobile/src/app/gioco/[id].tsx` (ajouté)
- `mobile/src/app/gioco/casa.tsx` (supprimé)
- `mobile/src/app/impostazioni.tsx`
- `mobile/src/app/index.tsx`
- `mobile/src/app/inizio/accedi.tsx`
- `mobile/src/app/inizio/benvenuti.tsx`
- `mobile/src/app/inizio/codice.tsx`
- `mobile/src/app/inizio/collega.tsx`
- `mobile/src/app/inizio/privacy.tsx`
- `mobile/src/app/inizio/progetti.tsx`
- `mobile/src/app/invito/[code].tsx`
- `mobile/src/app/ricordi/[id].tsx`
- `mobile/src/app/ricordi/index.tsx`
- `mobile/src/app/spazio-chiuso.tsx`
- `mobile/src/components/cuori.tsx` (ajouté)
- `mobile/src/components/domanda.tsx`
- `mobile/src/components/drawing.tsx` (ajouté)
- `mobile/src/components/giardino.tsx`
- `mobile/src/components/giochi.tsx`
- `mobile/src/components/inizio.tsx`
- `mobile/src/components/noi-dates.tsx`
- `mobile/src/components/noi-sheets.tsx`
- `mobile/src/components/noi.tsx`
- `mobile/src/components/oggi.tsx`
- `mobile/src/components/partita-open.tsx` (ajouté)
- `mobile/src/components/partita-play.tsx` (ajouté)
- `mobile/src/components/partita.tsx` (ajouté)
- `mobile/src/components/percorso.tsx`
- `mobile/src/components/ricordi-sheets.tsx`
- `mobile/src/components/ricordi.tsx`
- `mobile/src/components/rituale.tsx` (ajouté)
- `mobile/src/components/rows.tsx` (ajouté)
- `mobile/src/components/sheet.tsx`
- `mobile/src/components/skeleton.tsx` (ajouté)
- `mobile/src/components/states.tsx` (ajouté)
- `mobile/src/components/timer.tsx` (ajouté)
- `mobile/src/components/ui.tsx`
- `mobile/src/components/waiting.tsx`
- `mobile/src/lib/cuori.ts` (ajouté)
- `mobile/src/lib/dolci.ts` (ajouté)
- `mobile/src/lib/drawing.ts` (ajouté)
- `mobile/src/lib/errors.it.ts`
- `mobile/src/lib/fit.ts` (supprimé)
- `mobile/src/lib/fixtures.ts`
- `mobile/src/lib/giochi.ts`
- `mobile/src/lib/haptics.ts` (ajouté)
- `mobile/src/lib/impostazioni.ts`
- `mobile/src/lib/invio.ts` (ajouté)
- `mobile/src/lib/invito.ts`
- `mobile/src/lib/journey.ts`
- `mobile/src/lib/noi-forms.ts`
- `mobile/src/lib/noi.ts`
- `mobile/src/lib/partita.ts` (ajouté)
- `mobile/src/lib/pilastri.ts` (ajouté)
- `mobile/src/lib/reactions.ts`
- `mobile/src/lib/ricordi.ts`
- `mobile/src/lib/rituale.ts` (ajouté)
- `mobile/src/lib/routing.ts`
- `mobile/src/lib/sealed.ts`
- `mobile/src/lock/LockGate.tsx`
- `mobile/src/lock/PinSetup.tsx`
- `mobile/src/offline/queue.ts`
- `mobile/src/push/PushHandlers.tsx`
- `mobile/src/push/routes.ts`
- `mobile/src/state/account-data.ts`
- `mobile/src/state/live.ts` (ajouté)
- `mobile/src/state/session.tsx`
- `mobile/src/state/snapshot.ts` (ajouté)
- `mobile/src/state/ti-penso.ts` (ajouté)
- `mobile/src/state/tonight.ts` (ajouté)

### Le serveur (43)

- `frontend/src/app/api/couple/dates/route.ts`
- `frontend/src/app/api/couple/games/casa/route.ts` (supprimé)
- `frontend/src/app/api/couple/games/partite/[id]/parte/route.ts` (ajouté)
- `frontend/src/app/api/couple/games/partite/[id]/route.ts` (ajouté)
- `frontend/src/app/api/couple/games/partite/[id]/scelta/route.ts` (ajouté)
- `frontend/src/app/api/couple/games/partite/[id]/vista/route.ts` (ajouté)
- `frontend/src/app/api/couple/games/partite/route.ts` (déplacé)
- `frontend/src/app/api/couple/games/played/route.ts` (supprimé)
- `frontend/src/app/api/couple/games/route.ts`
- `frontend/src/app/api/couple/join/route.ts`
- `frontend/src/app/api/couple/projects/[id]/route.ts`
- `frontend/src/app/api/couple/projects/[id]/steps/route.ts`
- `frontend/src/app/api/couple/projects/route.ts`
- `frontend/src/app/api/cron/couple-ritual/route.ts`
- `frontend/src/app/api/me/garden/route.ts`
- `frontend/src/app/api/mobile/auth/refresh/route.ts`
- `frontend/src/lib/server/noidue/account.ts`
- `frontend/src/lib/server/noidue/content.ts`
- `frontend/src/lib/server/noidue/couple-dates.ts`
- `frontend/src/lib/server/noidue/couple-route.ts`
- `frontend/src/lib/server/noidue/couple.ts`
- `frontend/src/lib/server/noidue/day.ts`
- `frontend/src/lib/server/noidue/db-errors.ts` (ajouté)
- `frontend/src/lib/server/noidue/flame.ts`
- `frontend/src/lib/server/noidue/game-access.ts` (ajouté)
- `frontend/src/lib/server/noidue/games-content.ts`
- `frontend/src/lib/server/noidue/games-decks.ts` (ajouté)
- `frontend/src/lib/server/noidue/games.ts`
- `frontend/src/lib/server/noidue/garden.ts`
- `frontend/src/lib/server/noidue/journey-content.ts`
- `frontend/src/lib/server/noidue/journey.ts`
- `frontend/src/lib/server/noidue/legal.ts`
- `frontend/src/lib/server/noidue/mood.ts`
- `frontend/src/lib/server/noidue/once.ts` (ajouté)
- `frontend/src/lib/server/noidue/partite.ts` (ajouté)
- `frontend/src/lib/server/noidue/project-templates.ts`
- `frontend/src/lib/server/noidue/projects.ts`
- `frontend/src/lib/server/noidue/push-delivery.ts`
- `frontend/src/lib/server/noidue/push.ts`
- `frontend/src/lib/server/noidue/question-choice.ts` (ajouté)
- `frontend/src/lib/server/noidue/rhythm.ts` (ajouté)
- `frontend/src/lib/server/noidue/ritual.ts`
- `frontend/src/lib/server/noidue/types.ts`

### Les tests (52)

- `frontend/src/app/api/couple/couple-routes.test.ts`
- `frontend/src/app/api/couple/games-routes.test.ts`
- `frontend/src/app/api/couple/sent-again-routes.test.ts` (ajouté)
- `frontend/src/app/api/cron/noidue-crons.test.ts`
- `frontend/src/app/api/mobile/auth/routes.test.ts`
- `frontend/src/lib/server/noidue/account.test.ts`
- `frontend/src/lib/server/noidue/content.test.ts`
- `frontend/src/lib/server/noidue/couple-dates-tick.test.ts`
- `frontend/src/lib/server/noidue/couple-route.test.ts` (ajouté)
- `frontend/src/lib/server/noidue/couple.test.ts`
- `frontend/src/lib/server/noidue/day.test.ts`
- `frontend/src/lib/server/noidue/flame.test.ts`
- `frontend/src/lib/server/noidue/games-decks.test.ts` (ajouté)
- `frontend/src/lib/server/noidue/games.test.ts`
- `frontend/src/lib/server/noidue/garden.test.ts`
- `frontend/src/lib/server/noidue/journey-content.test.ts`
- `frontend/src/lib/server/noidue/journey.test.ts`
- `frontend/src/lib/server/noidue/legal.test.ts`
- `frontend/src/lib/server/noidue/mood.test.ts`
- `frontend/src/lib/server/noidue/partite.test.ts` (ajouté)
- `frontend/src/lib/server/noidue/projects.test.ts`
- `frontend/src/lib/server/noidue/push-delivery.test.ts`
- `frontend/src/lib/server/noidue/question-choice.test.ts` (ajouté)
- `frontend/src/lib/server/noidue/rhythm.test.ts` (ajouté)
- `frontend/src/lib/server/noidue/ritual.test.ts`
- `mobile/src/api/client.test.ts`
- `mobile/src/api/goodbye.test.ts` (ajouté)
- `mobile/src/api/retry.test.ts` (ajouté)
- `mobile/src/api/settle.test.ts` (ajouté)
- `mobile/src/components/keyboard.test.ts` (ajouté)
- `mobile/src/lib/cuori.test.ts` (ajouté)
- `mobile/src/lib/dolci.test.ts` (ajouté)
- `mobile/src/lib/drawing.test.ts` (ajouté)
- `mobile/src/lib/errors.it.test.ts`
- `mobile/src/lib/fit.test.ts` (supprimé)
- `mobile/src/lib/giochi.test.ts`
- `mobile/src/lib/impostazioni.test.ts`
- `mobile/src/lib/invio.test.ts` (ajouté)
- `mobile/src/lib/invito.test.ts`
- `mobile/src/lib/journey.test.ts`
- `mobile/src/lib/noi-forms.test.ts`
- `mobile/src/lib/noi.test.ts`
- `mobile/src/lib/partita.test.ts` (ajouté)
- `mobile/src/lib/pilastri.test.ts` (ajouté)
- `mobile/src/lib/reactions.test.ts`
- `mobile/src/lib/ricordi.test.ts`
- `mobile/src/lib/rituale.test.ts` (ajouté)
- `mobile/src/lib/sealed.test.ts`
- `mobile/src/offline/queue.test.ts`
- `mobile/src/push/routes.test.ts`
- `mobile/src/state/account-data.test.ts`
- `mobile/src/state/snapshot.test.ts` (ajouté)

### Les contenus (4)

- `frontend/content/cieli.it.json`
- `frontend/content/giochi.it.json` (ajouté)
- `frontend/content/progetti.it.json`
- `frontend/content/questions.it.json`

### La base de données (4)

- `frontend/prisma/migrations/20261226090000_noidue_humeur_heure/migration.sql` (ajouté)
- `frontend/prisma/migrations/20261226140000_noidue_partite/migration.sql` (ajouté)
- `frontend/prisma/migrations/20261226210000_noidue_ajout_unique/migration.sql` (ajouté)
- `frontend/prisma/schema.prisma`

### La documentation (4)

- `docs/superpowers/specs/2026-12-26-noidue-audit-design.md` (ajouté)
- `mobile/AGENTS.md`
- `mobile/FEUILLE-DE-ROUTE.md`
- `mobile/GUIDE.md`

### Les réglages (4)

- `mobile/app.json`
- `mobile/package.json`
- `package.json`
- `pnpm-lock.yaml`
