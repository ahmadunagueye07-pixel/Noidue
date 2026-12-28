# Noidue — état des lieux et feuille de route jusqu'aux stores

**Règle du projet :** rien ne part sur les stores tant que la V1 du cahier des
charges (§16) n'est pas complète, testée et auditée, sans aucun problème restant.
Les critères de recette du §18 servent de liste de contrôle finale.

## 1. Où on en est (28 décembre 2026)

- **L'administration, tranche 8 (votre accord du 27 décembre) :** faite. Votre
  espace privé, sur ordinateur et sur téléphone, en français et en italien : les
  15 états de la maquette 09.
  - **Y entrer :** dire qui vous êtes, puis un code à 6 chiffres de votre
    téléphone. Mode d'emploi dans [GUIDE.md](GUIDE.md), § 3.
  - **Tableau de bord :** les seuils de la bêta du cahier (§18), les couples encore
    actifs, le rituel du soir, la revue de chaque mois.
  - **Supervision :** une erreur du serveur ou un arrêt brusque de l'app devient
    une alerte, et vous êtes prévenu avant que les couples ne la signalent (§14).
  - **Codes Premium bêta :** un code ouvre Premium aux deux partenaires d'un couple
    testeur, donc aussi les deux jeux Torridi. Dans l'app : « Hai un codice? ».
  - **Uniquement des nombres :** aucun écran ne montre une réponse, un prénom, une
    photo ou un couple.
  - Audité : ce qui a été trouvé est corrigé. Détail dans
    [RAPPORT-AUDIT.md](RAPPORT-AUDIT.md), § 10.
- **« A doppio filo », le cœur tissé à deux (votre accord du 27 décembre) :**
  fait. C'est l'idée propre à Noidue : le rituel du soir laisse une trace que l'on
  ne peut faire qu'à deux.
  - **Chaque soir :** un fil par personne, à la couleur de sa météo. Répondre le
    fait traverser le cœur ; quand les deux ont répondu, les fils se croisent. Le
    cœur vit sur l'accueil, à la place des sept petites fenêtres.
  - **Le mercredi, « La frase a metà » :** une moitié de phrase chacun, sans voir
    l'autre. Réunies, elles font l'ourlet doré du cœur.
  - **Le dimanche :** le cœur est fini, « Il bollettino della domenica » raconte la
    semaine, et la collection « I vostri cuori » le garde, avec une image et une
    affiche des 52 derniers.
  - Ni points, ni série perdue : un soir manqué laisse un fil pâle.
  - Audité : 6 problèmes trouvés, 6 corrigés ; aucune faille exploitable. Détail
    dans [RAPPORT-AUDIT.md](RAPPORT-AUDIT.md), § 9.
- **Audit de l'app existante, corrections et améliorations (votre demande du 26
  décembre) :** fait. Rien n'a été reconstruit : même architecture, même
  identité visuelle, aucune technologie en plus.
  - **Jeux :** neuf des dix jeux n'ouvraient rien et le dixième pouvait attendre
    sans fin. Les dix se jouent maintenant à deux, chacun sur son téléphone et à
    son rythme ; les deux parts s'ouvrent ensemble.
  - **Chargements :** chaque appel a une limite de temps, un message clair avec
    « Riprova », et l'app s'ouvre sur sa dernière version, même sans réseau.
  - **Oggi :** une carte centrale pour le rituel, un seul bouton, puis trois
    piliers (Ascoltarsi, Giocare, Costruire).
  - **À deux :** l'autre rejoint, part, écrit ou répond : l'app ouverte suit
    seule, sans notification. Deux gestes à la même seconde ne donnent plus
    d'erreur, une réponse perdue en route n'ajoute rien deux fois, et chacun
    garde ses propres changements.
  - **Chaque soir différent :** questions et parcours qui ne se répètent pas, 26
    défis de la semaine, 24 questions douces, rappels plus discrets après une
    pause.
  - **« Le vostre date » et les cœurs :** vos dates avec un rappel la veille, et
    « Ti penso » qui arrive sur le téléphone de l'autre.
  - Le détail technique est dans
    `docs/superpowers/specs/2026-12-26-noidue-audit-design.md`.
- **Tranche 1, « la boucle du soir » :** terminée. Elle couvre Inizio, Oggi,
  Domanda, les notifications, le mode hors ligne et le verrou Face ID.
- **Tranche 2, « Noi et confiance » :** terminée. Elle couvre l'écran Noi,
  Impostazioni, le compte (se déconnecter, quitter l'espace, exporter,
  supprimer), les pages légales, les projets détaillés, les comptes à rebours,
  le partage du cycle, l'écran verrouillé avec le code à 4 chiffres et les
  états de Marco.
- **Tranche 3, « Domanda complète » :** terminée, sauf la relecture des 360
  questions par un natif. Elle couvre les réactions aux réponses, la série et
  les parcours de 7 soirs.
- **Tranche 5, « Souvenirs » :** terminée. Elle couvre la photo du jour, les
  souvenirs en photos et vidéos (album, détail, partage), les photos des
  projets et le jardin secret de chacun, avec un essai réel du stockage.
- **Tranche 6, « Giochi » :** terminée, sauf l'achat de l'abonnement (tranche
  7). Elle couvre les jeux rangés par envie, la sfida della settimana et la page
  Premium. Depuis l'audit du 26 décembre, les dix jeux se jouent vraiment à deux
  (deux demandent l'abonnement).
- **Photo de profil (votre demande du 21 décembre) :** faite. Chaque partenaire
  ajoute, change ou retire sa propre photo depuis Impostazioni ; elle remplace
  l'initiale partout (Oggi, Noi, Domanda, Impostazioni). Seuls les deux membres
  de l'espace la voient. Elle suit la personne d'un espace à l'autre, part avec
  son compte et figure dans son export (la sienne seulement). La page de
  confidentialité le dit. Audit : 2 problèmes trouvés, 2 corrigés. Le serveur
  copie désormais chaque fichier reçu, vérifie cette copie et ne montre qu'elle :
  un fichier renvoyé après coup par le même lien n'atteint jamais l'autre. Les
  fichiers d'un envoi abandonné sont effacés même si l'espace a été supprimé
  entre-temps. Essai en ligne sur le serveur de test : 41 vérifications passent
  (chacun sa photo, l'autre la voit à l'identique, un autre couple ne voit rien,
  une photo changée ou retirée est effacée du stockage). Les deux apps de test
  (Noidue et Noidue 2) sont reconstruites et auditées : aucun secret, mêmes clés
  de signature, elles remplacent les anciennes sans les désinstaller.
- **Passe design (21 décembre) :** sur toute l'app, sans changer vos
  maquettes. Tous les textes sont assez contrastés, et chaque bouton se touche
  sur au moins 44 points (il reste 4 liens dans une phrase, ce que les règles
  d'accessibilité acceptent). Le lecteur d'écran lit les boutons, les petits
  messages et le code de couple. Le réglage « Réduire les animations » du
  téléphone est respecté partout. Sur tablette ou téléphone pliant, l'app garde
  une largeur de téléphone, au centre. Les répétitions et le cadre vide de la
  météo sont retirés, et le petit message apparaît en bas, comme dans la maquette.
  Cette passe a été auditée : 3 problèmes trouvés, 3 corrigés.
- **Trois audits complets du code et une revue de sécurité :** 28 problèmes
  trouvés, 28 corrigés, chacun avec un test automatique. La revue de sécurité
  n'a trouvé aucune faille. Les tranches 3, 5 et 6 ont aussi été auditées, et
  ce qui a été trouvé est corrigé.
- **Tests :** 1 649 tests côté serveur et 568 côté application, tous verts, plus
  les parcours rejoués dans un navigateur avec deux téléphones à la fois
  (accueil, rituel, cœur tissé, jeux, dates, départs, réseau lent ou coupé) et
  l'administration sur ordinateur et téléphone.
  Le test à deux partenaires passe : la règle d'or est respectée et les
  réponses s'ouvrent en moins d'une seconde (le cahier exige moins de 5 s).
- **Vérifications automatiques de GitHub :** au vert. La mise à jour de sécurité
  est faite, et il ne reste aucune faille grave.
- **Préparation des stores :** la connexion Google native et les réglages de
  construction (EAS) sont prêts. Le guide des comptes est dans [STORES.md](STORES.md).
- **Essai sur téléphone :** un serveur de test en ligne et deux apps Android de
  test à installer sur le même téléphone (voir [GUIDE.md](GUIDE.md)) : « Noidue »,
  et « Noidue 2 » pour jouer le partenaire. Version du 28 décembre : tout ce qui
  précède, avec « Hai un codice? » dans Premium. Même signature qu'avant : elles
  remplacent les anciennes sans les désinstaller. Les 304 essais en ligne passent
  (101 pour la vie à deux, 41 pour les photos de profil, 18 pour le cœur tissé, 144
  pour l'administration). Les résultats complets sont dans
  [RAPPORT-AUDIT.md](RAPPORT-AUDIT.md). L'essai de cette version sur un vrai
  téléphone reste à faire.
- **Écrans des maquettes :** le Chat (7 états) est gardé pour la V2, votre
  décision du 19 décembre. La V1 compte donc 93 états : 88 sont faits, 2 sont
  commencés et 3 restent à faire. Le détail est juste en dessous. Les écrans du
  cœur tissé s'ajoutent aux maquettes et ne sont pas comptés ici.

### Les écrans, maquette par maquette

L'artefact de design contient 9 maquettes et 100 états : 85 pour l'app et 15
pour l'administration. Le Chat (7 états) est gardé pour la V2 : la V1 en compte 93.

✅ fait · 🟡 commencé · ⬜ à faire

| Maquette | États | ✅ | 🟡 | ⬜ | Ce qui manque | Tranche |
|---|---|---|---|---|---|---|
| 01 Inizio | 16 | 16 | 0 | 0 | — | 1 |
| 02 Marco | 11 | 11 | 0 | 0 | — | 2 |
| 03 Oggi | 8 | 8 | 0 | 0 | — | 3 |
| 04 Domanda | 7 | 7 | 0 | 0 | — (réactions et série ajoutées en tranche 3) | 3 |
| 05 Chat | 7 | — | — | — | gardé pour la V2 (votre décision du 19 décembre) | V2 |
| 06 Giochi | 16 | 12 | 1 | 3 | l'achat sur la page Premium et les 3 états des codes sconto | 7 |
| 07 Noi | 9 | 9 | 0 | 0 | — (photo du jour, jardin secret et souvenirs faits en tranche 5) | 5 |
| 08 Impostazioni | 11 | 10 | 1 | 0 | la carte « 1 abbonamento per due » de l'écran principal | 7 |
| 09 Admin | 15 | 15 | 0 | 0 | — (les coupons s'appliqueront avec l'abonnement, tranche 7) | 8 |
| **Total V1** | **93** | **88** | **2** | **3** | sans les 7 états du Chat (V2) | |

## 2. Les 27 fonctions du cahier (§11)

✅ fait · 🟡 commencé · ⬜ à faire

| # | Fonction | État | Tranche |
|---|---|---|---|
| 1 | Rituel du soir (Oggi) | ✅ | 1 |
| 2 | Question du jour et réponses verrouillées | ✅ | 1 |
| 3 | Série (streak) des réponses | ✅ dans l'archive (« N domande, scritte a quattro mani ») | 3 |
| 4 | Parcours thématiques de 7 jours | ✅ 8 thèmes, choisis d'après les projets | 3 |
| 5 | Quiz « devinez sa réponse » | ✅ « Quanto mi conosci » : chacun répond et devine en secret, tout s'ouvre ensemble | 6 |
| 6 | Dessins à deux | ✅ « Disegna il tuo partner » : un dessin au doigt chacun, les deux portraits s'ouvrent ensemble | 6 |
| 7 | Photo partagée du jour | ✅ visible tout de suite, rangée dans les souvenirs quand les deux l'ont partagée | 5 |
| 8 | Défi de la semaine | ✅ 26 défis, à cocher ensemble | 6 |
| 9 | Rappel du soir et archive des réponses | ✅ | 1 |
| 10 | 1 abonnement pour deux, essai de 7 jours | ⬜ | 7 |
| 11 | Météo du couple (5 humeurs, action douce, semaine) | ✅ | 1 |
| 12 | Flamme quotidienne | ✅ | 1 |
| 13 | Chat privé à deux | ⬜ **V2** (votre décision, voir § 6) | — |
| 14 | Messages vocaux | ⬜ **V2** (avec le Chat) | — |
| 15 | Appels audio et vidéo | ⬜ **V2** (voir § 6) | — |
| 16 | « Ti penso » | ✅ dans Oggi, Domanda et Noi, visible même sans notification (dans le Chat en V2) | 1 |
| 17 | Souvenirs en photos et vidéos | ✅ album, détail, partage, vidéos d'une minute, sans position GPS | 5 |
| 18 | 10 jeux rangés par envie | ✅ jouables à deux, chacun sur son téléphone (les 2 Torridi ouverts avec l'abonnement, tranche 7) | 6 |
| 19 | Projets de vie détaillés | ✅ avec les photos de chaque projet | 2 et 5 |
| 20 | Comptes à rebours | ✅ dans Oggi et dans Noi, avec « Le vostre date » et un rappel la veille | 2 |
| 21 | Cycle et grossesse : le réglage de partage | ✅ | 2 |
| 22 | Jardins secrets verrouillés | ✅ derrière Face ID ou le code, notes chiffrées | 5 |
| 23 | Épargne des projets | ✅ | 2 |
| 24 | Coach discret (contenus relus) | ⬜ **V2** (le cahier le place dans le Chat) | — |
| 25 | Invitation par WhatsApp | ✅ | 1 |
| 26 | Connexion Google / Apple | ✅ | 1 |
| 27 | Verrouillage Face ID / code | ✅ | 2 |
| +1 | Stabilité : zéro erreur 503 | 🟡 tests OK, test de charge à faire | 9 |
| +2 | 360 questions en italien natif | 🟡 360 écrites (répartition du §12), relecture native à faire : `docs/domande-da-rivedere.md` | 3 |
| +3 | Prix en euros, sous celui de Paired | ⬜ prix décidés (7,99 €/mois, 39,99 €/an), à mettre en place | 7 |
| +4 | « A doppio filo », le cœur tissé à deux (hors cahier) | ✅ le cœur, la phrase du mercredi, le bulletin, la collection et l'affiche | — |

**Bilan :** 22 fonctions faites, 2 commencées, 2 à faire pour la V1, et 4
gardées pour la V2 : le chat, les vocaux et le coach par votre décision, les
appels comme le cahier le permet.

## 3. Ce que les stores exigent en plus

- **Suppression du compte dans l'app**, avec export de ses données avant
  suppression. Apple, Google et le RGPD l'exigent, le cahier aussi (§15, §18).
  Fait. Il manque la page web que Google demande en plus, pour supprimer son
  compte sans rouvrir l'app : tranche 9.
- **Politique de confidentialité en italien**, publiée en ligne avant le
  lancement, ainsi que les conditions d'utilisation.
- **Aucun écran « In arrivo » :** Apple refuse les apps qui ont l'air
  inachevées. Giochi et la fin de Noi doivent donc être construits. L'onglet
  Chat, gardé pour la V2, est retiré de l'app.
- **Abonnement uniquement par les stores**, avec un bouton « Ripristina
  acquisti » (restaurer ses achats) et les conditions affichées avant l'achat.
- **Jeux « Piccante » et « Torride » :** ils doivent rester suggestifs, jamais
  explicites, avec un classement d'âge adapté. Depuis 2025, Apple classe les
  apps en 4+, 9+, 13+, 16+ et 18+ ; le questionnaire de chaque store fixera le
  nôtre. Le but : éviter le classement 18 ans, celui de Paired (18+ sur
  l'App Store italien, PEGI 18 sur Google Play).
- **Un accès de démonstration pour les vérificateurs :** un compte déjà en
  couple, pour qu'ils puissent tout essayer.
- **Les questionnaires de confidentialité** des deux stores (App Privacy chez
  Apple, Sécurité des données chez Google) : les réponses sont prêtes dans
  [STORES.md](STORES.md), § 9.
- **Relevé par l'audit du 21 décembre, fait le 26 :** les 3 correctifs d'Expo
  sont installés, et l'autorisation Android « afficher par-dessus les autres
  apps », héritée du modèle d'Expo, est retirée : l'app ne la demande jamais.
- **Avant la bêta, sur de vrais téléphones :** le clavier Android sous chaque
  champ, le dessin au doigt, les vibrations, la fluidité des cœurs et du cœur
  tissé, et l'enregistrement d'une image. L'aperçu du navigateur ne permet pas de
  les juger.

## 4. Les tranches restantes, dans l'ordre

Chaque tranche suit les maquettes de l'artefact : Marco, Noi, Impostazioni,
Giochi et Admin. Le Chat est gardé pour la V2.

**Tranche 2 — Noi et confiance** (obligatoire pour les stores) — ✅ terminée
- L'écran Noi et les réglages : heure du rituel, notifications (dont la météo
  du matin, en option), Face ID, réglage du partage du cycle.
- L'écran verrouillé des maquettes, avec le code à 4 chiffres en secours du
  Face ID.
- Les états de Marco qui manquent : l'écran « Giulia ti aspetta », le cas
  « déjà dans un autre espace », la confirmation des projets de Giulia et
  « Ne parliamo ».
- Le compte : se déconnecter, quitter le couple, exporter ses données,
  supprimer son compte (avec confirmation).
- Les pages légales en italien, servies par le serveur Noidue.
- Les projets de vie détaillés : étapes, responsables, compte à rebours,
  épargne, célébration (avec la notification « étape terminée »). Les comptes
  à rebours des dates importantes, dans Oggi et dans Noi.
- *Critère de sortie :* la suppression efface tout et le confirme. Les projets
  types (Matrimonio en 9 étapes, Bebè en 5) sont conformes aux maquettes.

**Tranche 3 — Domanda complète** — 🟡 terminée, sauf la relecture native des 360 questions
- Les réactions aux réponses, la série affichée, les parcours de 7 jours.
- Le catalogue de 360 questions classées par registre, avec les 30 premiers
  jours figés : un brouillon que j'écris, marqué « à relire par un natif ».
- *Critère de sortie :* 360 questions relues et validées par votre relecteur.

**Tranche 4 — Chat : retirée de la V1, gardée pour la V2** (votre décision du
19 décembre 2026)
- En V2 : les messages, les vocaux, « Ti penso » dans le chat, la discussion
  liée à la question du soir et le coach discret (des contenus écrits et relus).

**Tranche 5 — Souvenirs** — ✅ terminée
- Les photos et vidéos, la photo du jour partagée, les photos liées aux
  projets, et les jardins secrets verrouillés. Les fichiers ne sont lisibles que
  par les deux partenaires.
- Fait : la photo du jour (vue tout de suite par l'autre, rangée dans les
  souvenirs quand les deux l'ont partagée), l'album « I vostri ricordi » et
  celui de chaque projet, le détail d'un souvenir (modifier, supprimer,
  partager), les vidéos d'une minute, et le jardin secret de chacun, ouvert par
  Face ID ou le code et refermé dès que l'app quitte l'écran.
- Vie privée : chaque photo est redessinée sur le téléphone sans ses
  métadonnées, la position GPS des vidéos est effacée avant l'envoi, les
  fichiers sont dans un stockage privé (liens valables une heure), les notes du
  jardin sont chiffrées. La page de confidentialité le dit.
- Hébergement choisi : le stockage d'objets de Neon, déjà utilisé pour la base
  (aucun fournisseur ni abonnement en plus). Sur Vercel, la production demande
  les variables NOIDUE_STORAGE_*.
- Essai réel du stockage de test (20 décembre) : un envoi à la bonne taille et
  au bon type est accepté, un envoi trop court ou d'un autre type est refusé, la
  lecture partielle marche, un lien non signé est refusé, la suppression efface.
- Nouvelle app Android de test (21 décembre), avec les modules natifs des
  photos et vidéos. Essai en ligne sur le serveur de test : un souvenir avec
  photo, relue à l'identique par l'autre ; un fichier qui ment sur son type est
  refusé ; une adresse d'envoi déjà utilisée ne remplace rien ; la photo du jour
  à deux, une seule par personne ; le jardin secret invisible pour le partenaire ;
  à la suppression du compte, les fichiers sont effacés du stockage.

**Tranche 6 — Giochi** — ✅ terminée (sauf l'achat, tranche 7)
- Les 10 jeux rangés par envie (Dolce, Piccante, Torride), le quiz « devinez
  sa réponse », les dessins à deux et le défi de la semaine. Les textes des jeux
  sont écrits en italien et relus par un natif.
- Fait : l'écran (filtres, suggestion du soir liée aux projets, sfida della
  settimana, « Giocato oggi », Premium voilé), la fiche d'un jeu, « Ricordi a
  sorpresa » tiré de l'archive, et la partie à deux « Casa dei sogni » avec
  des choix scellés jusqu'au choix de l'autre. Textes à faire relire par un natif.
- Écart assumé avec la maquette : « Parlatene in Chat » est retiré (Chat en V2).
  Le projet Casa ouvre directement « La vostra casa dei sogni », vos choix à deux.
- Depuis l'audit du 26 décembre : un même moteur pour les dix jeux. Chacun joue
  sa part en secret, puis tout s'ouvre ensemble ; « Partite aperte » dit à qui
  c'est le tour. « Ricordi a sorpresa » se joue à un seul téléphone.

**Tranche 7 — Abonnement**
- L'essai de 7 jours, la règle « 1 abonnement = 2 », le prix en euros et le
  niveau Torride réservé au Premium. À la fin de l'abonnement, souvenirs,
  archive et projets restent consultables.
- Les achats se testent en mode « bac à sable » des stores : rien n'est public.
- **Le prix, revu après l'analyse de Paired (20 décembre 2026).** Dans vos
  captures et votre vidéo, Paired demande 14,99 €/mois ou 59,99 €/an. Quand on
  ferme sa page d'abonnement, il propose 29,99 €/an (−50 %), avec un compte à
  rebours « aujourd'hui seulement ». La cible du cahier (39,99 à 49,99 €/an)
  est donc plus chère que sa promotion. On ne vend pas Noidue sur le prix, mais
  sur l'italien natif, le rituel du soir et la vie privée.
- **Les prix de Paired en Italie, vérifiés le 20 décembre 2026.** Sur l'App
  Store italien : 14,99 €/mois, et quatre prix pour l'année (74,99 €, 59,99 €,
  39,99 € et 29,99 €), selon les offres qu'il montre. Sur Google Play Italie,
  ses achats vont de 1,09 € à 104,99 € (le détail n'y est pas public). Notre
  mensuel (4,99 à 9,99 €) reste nettement moins cher. Notre annuel l'est face à
  ses prix pleins (74,99 € et 59,99 €), pas face à ses promotions.
- **Nos prix (votre décision du 20 décembre 2026) :** 7,99 €/mois et
  39,99 €/an pour le couple, toute l'année, sans fausse promotion. C'est
  environ moitié moins que les prix pleins de Paired. Comme le prévoit le
  cahier, on ne les changera qu'après le lancement, d'après les vrais chiffres
  (combien de couples s'abonnent après l'essai).
- **« 1 abonnement pour 2 » :** Paired le propose aussi. On le garde, mais ce
  n'est plus ce qui nous distingue. Il doit marcher du premier coup : sur
  l'App Store italien, un avis reproche à Paired que le partenaire a payé pour
  les deux, mais que l'autre compte reste en version gratuite. On le testera
  sur deux téléphones (critère du §18 du cahier).
- **L'essai est proposé après la première soirée à deux** (la première
  flamme), jamais avant. Paired, lui, montre sa page d'abonnement avant même
  la première question.
- **Aucune fausse urgence, aucun chiffre invérifiable :** pas de compte à
  rebours, pas de « aujourd'hui seulement », pas de nombre d'avis inventé.
  C'est interdit en Europe (en Italie, l'autorité des consommateurs, l'AGCM,
  sanctionne ces pratiques), et Apple refuse les apps qui trompent leurs
  utilisateurs.
- **Trois retouches** (votre accord du 20 décembre 2026), faites le 26 décembre :
  - à l'étape Privacy d'Inizio, un exemple de notification (« Marco ha
    risposto — La sua risposta è sigillata. Tocca a te. ») juste avant la
    demande du téléphone, pour qu'on sache à quoi on dit oui ;
  - « Insieme da » proposé, sans obligation, à la fin d'Inizio : les comptes à
    rebours sont remplis dès le premier soir. C'est un petit écart avec la
    maquette Inizio ;
  - une demande d'avis au bon moment, par exemple après 7 flammes, avec la
    fenêtre officielle du téléphone et sans question avant (règles d'Apple et
    de Google).

**Tranche 8 — Administration** (maquette 09) — ✅ terminée (sauf ce qui attend l'abonnement, tranche 7)
- Un espace web réservé au porteur de projet, sur ordinateur et sur téléphone,
  en français et en italien : tableau de bord, abonnements, coupons de réduction
  et supervision (alertes, erreurs, santé du service).
- Une connexion protégée par une vérification en deux étapes.
- **Des compteurs anonymes uniquement :** l'administration ne voit jamais les
  réponses, les messages ni les photos des couples.
- Les coupons passent par les offres des stores (Apple et Google Play).
- *Critère de sortie :* les 15 états de la maquette sont conformes, et aucun
  écran ne permet de lire le contenu d'un couple.
- Fait : tout ce qui précède, plus les codes Premium bêta et leur champ dans
  l'app, et le compte anonyme des arrêts brusques de l'app.
- Attend la tranche 7 : les ventes, la conversion, les désabonnements, et
  l'application des coupons au paiement. D'ici là, ces cases affichent « — » avec
  la raison, jamais un chiffre inventé.
- Attend vos comptes : la connexion Google de l'administration (Google Cloud) et
  les alertes par e-mail (Resend et votre domaine).
- Écarts assumés avec la maquette : la ligne « Appels audio et vidéo » est retirée
  (V2), et l'année est à 39,99 €, votre décision du 20 décembre.

**Tranche 9 — Recette finale**
- Test de charge (zéro erreur 503), ouverture d'Oggi en moins de 2 secondes,
  sessions sans plantage (objectif : plus de 99,5 % ; l'app les compte depuis la
  tranche 8, et l'administration les montre).
- La page web pour demander la suppression de son compte (règle de Google).
- Audit complet final : code, sécurité, confidentialité, textes 100 % italiens.
- *Critère de sortie :* toutes les cases du §18 sont cochées.

**Ensuite, comme le prévoit le cahier (§17) :**
1. **Bêta fermée de 14 jours avec 10 couples**, via TestFlight et le test fermé
   de Google. Ce n'est pas public. C'est aussi ce que Google exige pour un compte
   personnel (12 testeurs pendant 14 jours).
2. **Soumission aux stores**, seulement si la bêta est réussie. Pour la fiche :
   une idée par image, des titres en italien et notre propre style. Jamais le
   nom d'un concurrent, ni dans le texte ni dans les mots-clés : les stores le
   refusent.

## 5. Comment chaque tranche est validée

1. Relecture des maquettes, puis un plan écrit.
2. Construction, avec des tests automatiques pour chaque règle.
3. **Audit complet du code** : bugs, sécurité, règle d'or, confidentialité.
4. Corrections, puis **nouvel audit, jusqu'à zéro problème**.
5. Essai réel dans le navigateur et test à deux partenaires.
6. Envoi sur GitHub, avec les vérifications automatiques au vert.

## 6. Décisions de chef de projet

- **Chat en V2 (votre décision du 19 décembre 2026).** La V1 n'a pas de chat :
  ni messages, ni vocaux, ni coach discret (le cahier le place dans le Chat).
  L'onglet Chat et le bouton « Parlatene in Chat » sont retirés : la barre passe
  à 4 onglets. « Ti penso » reste dans Oggi et dans Domanda.
- **Appels audio et vidéo en V2.** Le cahier le permet (« V1 si stable, sinon
  V2 »), et une V1 sans appels vaut mieux qu'une V1 avec des appels instables.
- **Pas de service payant au cœur du produit** (§13). Les jeux à deux (et le
  chat en V2) passent par le serveur Noidue lui-même.
- **Contenu :** je rédige des brouillons (questions, jeux, coach), toujours
  marqués « à relire par un natif ». Rien n'est présenté comme définitif sans
  votre relecteur.
- **Concurrence : Paired** (analyse du 20 décembre 2026, d'après vos captures
  et votre vidéo). Ses fonctions sont déjà prévues dans nos tranches V1 :
  réactions et parcours (tranche 3), souvenirs (5), jeux (6), abonnement (7).
  Il est encore peu présent en Italie : 172 notes seulement sur l'App Store
  italien. Ce qui nous distingue :
  - un italien natif et neutre, alors que Paired n'est pas traduit en italien
    (sa fiche italienne liste le français, l'anglais et l'allemand), garde des
    restes d'anglais et, en français, n'accorde qu'au masculin ;
  - un accueil en 4 étapes qui demande peu de données, quand Paired compte une
    quinzaine d'écrans (date de naissance, genre, photo…) ;
  - un seul rendez-vous par soir, et une vie privée protégée.
- **On ne copie rien de Paired :** ni ses écrans, ni ses textes, ni ses
  questions, ni ses illustrations, ni ses noms de packs.
- **« A doppio filo » (votre accord du 27 décembre 2026).** Le cœur tissé
  remplace les sept petites fenêtres de l'accueil, et rien d'autre : la flamme, les
  trois étapes, les jeux et Noi restent. Les deux moitiés de cœur qui se
  rejoignent restent aussi. Une image ne montre que des prénoms, des dates et des
  couleurs ; la phrase a la sienne, seulement quand on la demande. Les phrases se
  gardent avec leur cœur, sans liste à part.
- **Gardé pour après la V1 :** une ligne « Perché questa domanda » sous les
  questions (du contenu à écrire et à faire relire), puis, après le lancement,
  une question facultative « Come ci hai conosciuto? ».
- **Prix (votre décision du 20 décembre 2026) :** 7,99 €/mois et 39,99 €/an
  pour le couple, toute l'année, sans fausse promotion (détail à la tranche 7).
- **À décider avec vous à la tranche 7 :**
  - **RevenueCat**, que je recommande : il est gratuit jusqu'à 2 500 $ de
    revenus par mois, puis prend 1 %, et il fiabilise beaucoup les abonnements ;
  - **ou** une connexion directe aux stores, gratuite mais plus longue à construire.
- **Décidé à la tranche 5 :** les photos et vidéos sont hébergées dans le
  stockage d'objets de Neon, privé, sans fournisseur de plus.

## 7. Ce dont j'ai besoin de vous, et quand

Ce qui prendra le plus de temps maintenant, ce sont les vérifications des stores,
pas le code. Tout le premier tableau peut commencer aujourd'hui.

### À lancer tout de suite

| Quoi | Prix | Délai | Ce que ça débloque |
|---|---|---|---|
| **Le compte Google Play Console** | 25 $, une seule fois | environ 3 jours ouvrés pour vérifier votre identité, selon Google | le test fermé, le Play Store, et la construction de l'abonnement (tranche 7) |
| **12 personnes avec un téléphone Android**, qui gardent l'app et s'en servent 14 jours de suite ; 15, c'est plus sûr | — | 14 jours, puis la réponse de Google : en général 7 jours ou moins | l'accord de Google pour publier. C'est sa règle pour un compte personnel. Idéalement, de vrais couples italiens |
| **Le compte Apple Developer** | 99 $ par an | incertain : Apple ne s'engage sur aucun délai, et certains attendent des semaines | l'app sur iPhone (TestFlight, puis l'App Store) et la connexion Apple |
| **Une personne de langue maternelle italienne** | à voir avec elle | — | la relecture : les 360 questions, les jeux, les écrans, les débuts de phrases, le bulletin et le nom « A doppio filo » |

Les 14 jours ne commencent qu'une fois l'app sur la piste de test fermé de Google :
il faut d'abord le compte vérifié, puis tout le tableau suivant. Une personne qui
part avant la fin ne compte plus : d'où les 15.

### Avant d'inviter de vrais couples

| Quoi | Prix | À quoi ça sert |
|---|---|---|
| Un projet **Google Cloud** et **Firebase** | gratuits | la connexion « Continua con Google », et les notifications sur Android |
| Le domaine **noidue.app** | environ 15 $ par an | l'adresse du serveur, les pages légales, les liens d'invitation |
| **Vercel Pro** | 20 $ par mois | le vrai serveur : la question du soir et les notifications partent toutes seules |
| **Vos coordonnées légales** : nom ou société, e-mail de contact, adresse postale | — | elles s'affichent dans la politique de confidentialité et les conditions |
| **Un juriste**, si possible | à voir | valider ces deux textes |

Ne commencez pas avec la version de test : sa connexion ouvre un compte par
prénom. Il faut la connexion Google d'abord.

### Plus tard, quand il y aura du trafic

| Quoi | Prix | À quoi ça sert |
|---|---|---|
| **Upstash** (Redis) | gratuit pour commencer | compter ensemble les essais de codes d'invitation quand le serveur tourne en plusieurs copies |

**Décidé le 28 décembre 2026 :** Noidue démarre sans. Vérifié ce jour-là sur la
version construite, en mode « vrai serveur » et en deux copies : une soirée à deux
se déroule entièrement, et la tâche du soir ne fait aucun doublon.

**Avant de le brancher,** le serveur a besoin d'une petite correction : aujourd'hui,
une panne d'Upstash ou un quota gratuit dépassé arrêterait la question du soir, les
notifications et le renouvellement des sessions. Les deux variables `UPSTASH_…`
restent donc vides jusque-là.

### Vos décisions

- **L'abonnement (tranche 7) :** RevenueCat, que je recommande, ou une connexion
  directe aux stores (§ 6). Et votre statut d'entreprise, qui fixe la commission
  des stores (15 % pour une petite entreprise, à confirmer).

Où créer chaque compte et où va chaque clé : [STORES.md](STORES.md).
