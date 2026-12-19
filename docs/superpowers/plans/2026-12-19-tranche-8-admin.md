# Tranche 8 — Administration (maquette 09)

**But :** l'espace web du porteur de projet, en français et en italien, sur
ordinateur et téléphone : connexion protégée par une vérification en deux
étapes, tableau de bord, abonnements, supervision. **Compteurs anonymes
uniquement** : aucun écran ne permet de lire une réponse, un message ou une
photo d'un couple (cahier §15, §18).

## Décisions

- **Pages :** `frontend/src/app/admin/*` (Next.js, même serveur). Langue FR/IT
  choisie par un sélecteur, mémorisée dans un cookie non sensible.
- **Qui entre :** un utilisateur au rôle `SUPERADMIN` (rôle déjà prévu par le
  projet de départ, créé avec `pnpm db:make-superadmin <email>`). Tout autre
  compte voit « Accès refusé ».
- **Connexion :** Google (flux web déjà présent, inerte sans les clés Google),
  Apple quand le compte Apple Developer existera. Sur le serveur de test
  seulement : connexion avec le code de test (même garde que l'app :
  `VERCEL_ENV=preview` + code ≥ 12 caractères), jamais en production.
- **Deux étapes (TOTP, RFC 6238) obligatoires :** enrôlement au premier accès
  (QR code), secret chiffré au repos, code à 6 chiffres, fenêtre ±1 pas,
  anti-rejeu (un pas déjà utilisé est refusé), 5 essais par 15 minutes.
- **Session admin :** cookie httpOnly signé, 30 minutes sans activité, lié à
  la version de jeton de l'utilisateur (une déconnexion partout l'invalide).
  Toute action d'écriture passe par `logAdminAction` (journal d'audit).
- **Données :** calculées à la demande depuis la base, agrégées (comptes,
  pourcentages) — jamais de texte de couple, jamais d'identifiant de couple à
  l'écran. Les seuils du §18 sont codés tels quels.
- **Bêta / production :** chaque serveur a sa propre base ; l'admin montre
  l'environnement où il tourne (bandeau sauge en bêta), sans mélanger.

## Étapes

1. Session admin + TOTP + écrans Connexion / Vérification / Code incorrect /
   Accès refusé (4 états). Tests : rejeu, essais, rôle, expiration.
2. Tableau de bord : seuils §18, comptes par formule, rituel du soir, couples
   actifs chaque jour, revue mensuelle, chargement, données indisponibles,
   bêta premier jour (5 états).
3. Supervision : alertes (enregistrées par le serveur : erreurs 5xx, échecs
   des tâches, notifications refusées), détail et « traitée » avec note,
   services, être prévenu (2 états + liste).
4. Abonnements : essais, chiffre d'affaires, codes Premium bêta, coupons
   (liste, création, modification). Les coupons ne s'appliquent aux vrais
   paiements qu'avec la tranche 7 (offres des stores) (4 états).
