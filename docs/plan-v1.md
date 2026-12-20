# Plan de la V1 et de la V1.1

Un lot à la fois, dans l'ordre. Chaque lot se termine quand ses critères d'acceptation
sont vérifiés et que `pnpm test` passe. Les dates sont des repères, pas des promesses.

## V1 — pour le 1er janvier 2027

### Lot 0 · Socle (21–22 déc.)

- Monorepo pnpm : `apps/web`, `apps/server`, `packages/core`, TypeScript strict, ESLint, Prettier.
- Vitest configuré sur les trois paquets.
- Front React + Vite en PWA installable (manifest, icônes, service worker, hors ligne).
- Serveur Fastify avec `/api/health`.
- Dockerfile + `docker-compose.yml` (front servi par le serveur, volume `/data`).
- `.env.example` avec toutes les variables de `CLAUDE.md`.
- Authentification mono-utilisateur : passkey (SimpleWebAuthn), mot de passe en secours,
  cookie de session httpOnly de longue durée.

Critères : l'app s'installe sur l'écran d'accueil Android depuis le domaine en HTTPS,
s'ouvre hors ligne, et redemande la connexion seulement sur un nouvel appareil.

### Lot 1 · Règles métier (`packages/core`, 22–23 déc.)

Écrire les tests d'abord, puis le code.

- Modèle : habitudes, pointages, jokers, pauses, pesées, séances réalisées.
- Calcul des séries quotidiennes et hebdomadaires, des records et de la réserve de jokers.
- Bilan du jour arrêté au lendemain 12:00 (rattrapage).
- Jokers sucrés (2 par semaine, remis le lundi).
- Mode pause (14 jours par an, réglable).
- Progression des séances (+5 s ou +1 répétition si tout est réussi).

Critères : tous les cas limites listés dans `CLAUDE.md` sont couverts par un test.

### Lot 2 · Écran Aujourd'hui + stockage (23–24 déc.)

- IndexedDB avec Dexie, schéma versionné.
- Écran Aujourd'hui fidèle à la maquette `Main.dc.html` : anneau de progression, jokers,
  groupes Alimentation et Sport, bouton Joker sucré, accès à la veille pour le rattrapage.
- Barre d'onglets : Aujourd'hui, Menus (vide en V1, message « arrive le 15 janvier »),
  Entraînement, Progrès.

Critères : un pointage complet prend moins de 30 secondes ; les données survivent à un
redémarrage du téléphone ; l'app reste utilisable en mode avion.

### Lot 3 · Séance guidée (24–26 déc.)

- Les 8 exercices et les séances A, B, C du cahier des charges, en données (pas en dur dans l'UI).
- Écran de séance fidèle à `Seance.dc.html`, avec une pose fixe par exercice (SVG du mannequin).
- Minuteur, tours, repos, bips et vibration, écran maintenu allumé (Wake Lock).
- « Réussi » ou « Trop dur » à chaque exercice, progression appliquée à la séance suivante.
- Fin de séance → la case gainage du jour est cochée automatiquement.

Critères : une séance complète se fait téléphone posé au sol, sans toucher l'écran sauf
pour « Réussi » ou « Trop dur ».

### Lot 4 · Pesée, tour de taille et Progrès (26 déc.)

- Saisie hebdomadaire du poids et du tour de taille (rappel le lundi matin).
- Écran Progrès fidèle à `Progres.dc.html` : courbe et tendance (régression linéaire),
  séries avec records, réserve de jokers, progression en planche.

### Lot 5 · Réglages (27 déc.)

- Écran fidèle à `Reglages.dc.html` : seuils, rappels, mode pause, export JSON, import JSON.

### Lot 6 · Serveur : sauvegardes et rappels (27 déc.)

- Sauvegarde automatique chaque nuit (le front envoie un export chiffré au serveur),
  restauration en un clic depuis les réglages.
- Web Push : rappel du soir (21 h par défaut) et rappel de pesée.

Critères : effacer les données du navigateur puis restaurer redonne exactement les
mêmes séries ; les rappels arrivent app fermée.

### Lot 7 · Rodage (28–31 déc.)

- Utilisation réelle à blanc, correction des bugs, ajustement des seuils.
- Remise à zéro des données de test le 31 au soir.

## V1.1 — pour le 15 janvier 2027

### Lot 8 · Relais Mealie

- Routes serveur vers l'API Mealie (planning, recettes, liste de courses, recette cuisinée),
  vérifiées sur `<MEALIE_URL>/docs`.
- Cache des menus de la semaine sur le téléphone, affichage du dernier cache si Mealie
  ne répond pas.

### Lot 9 · Menus et choix de recette

- Écrans fidèles à `Menus.dc.html` et `Choix.dc.html`.
- « Je l'ai cuisiné » coche Légumes si la recette porte le tag « riche en légumes »,
  et le défi légume si elle porte le tag « défi légume ».
- Le compteur de la semaine indique combien de repas valident l'habitude légumes.

### Lot 10 · Mannequin animé

- Squelette SVG articulé (tête, tronc, bras, avant-bras, cuisses, jambes).
- Chaque exercice décrit par 2 ou 3 poses clés en données ; l'app interpole entre elles
  au tempo de la séance ; côté droit calculé en miroir.
- Zone à contracter surlignée, `prefers-reduced-motion` respecté.
- Le prototype du dead bug dans `Seance.dc.html` sert de point de départ.
