# Tonus — app de résolutions 2027

App personnelle (un seul utilisateur) qui transforme les résolutions
2027 en un pointage quotidien de moins de 30 secondes, motivé par des séries avec jokers :
plus de légumes, moins de sucre et de grignotage, gainage pour jouer libéro au volley,
suivi du poids et du tour de taille.

## Sources de vérité

- `docs/cahier-des-charges.md` : le cahier des charges complet. En cas de doute sur une
  règle, c'est lui qui fait foi. Les décisions prises sont dans sa section « Décisions prises ».
- `docs/maquettes/*.dc.html` : les maquettes validées (6 écrans de téléphone, 390 × 844).
  Ce sont des références visuelles : lis leurs styles inline pour les couleurs, tailles,
  espacements et la structure. Ne réutilise pas leur code tel quel (format propre à
  l'outil de maquettes, le script `support.js` n'est pas fourni).
- `docs/plan-v1.md` : les lots de travail, dans l'ordre, avec leurs critères d'acceptation.

## Calendrier

- V1 le 1er janvier 2027 : pointage, séries et jokers, objectifs hebdo, séances guidées
  (poses fixes), pesée et tour de taille saisis à la main, progrès, réglages, rappels, sauvegarde.
- V1.1 le 15 janvier : menus Mealie (lecture, planification, « Je l'ai cuisiné »),
  mannequin animé pour les 8 exercices.
- V2 (février–mars, à confirmer) : app Android native, poids lu via Health Connect.

Priorité absolue : ce qui fait tenir les habitudes dès le 1er janvier. Tout le reste attend.

## Stack et structure

Monorepo pnpm, TypeScript partout.

```
apps/web      React + Vite + TypeScript, PWA (vite-plugin-pwa), IndexedDB (Dexie)
apps/server   Node + Fastify : auth, relais Mealie, Web Push, sauvegardes
packages/core Règles métier pures (séries, jokers, rattrapage, pause, progression)
              Aucune dépendance au DOM ni au réseau. Testé avec Vitest.
docker/       Dockerfile(s) et docker-compose.yml
```

- Le front ne parle qu'à son propre backend (`/api/...`), jamais directement à Mealie.
- Les données du quotidien vivent sur le téléphone (IndexedDB). Le serveur stocke
  seulement les sauvegardes, les abonnements push et la session.
- Les séries ne sont jamais stockées : elles sont recalculées à partir des pointages,
  des jokers et des pauses par `packages/core`.

## Règles métier essentielles (détail dans le cahier des charges)

- Fuseau horaire : Europe/Paris. Une journée va de 00:00 à 23:59, heure locale.
- Rattrapage : on peut cocher la veille jusqu'au lendemain 12:00. Le bilan d'un jour
  (série +1, joker consommé ou remise à 0) n'est arrêté qu'à ce moment-là.
- Une série par habitude. Habitudes quotidiennes : légumes (déjeuner ET dîner),
  pas de grignotage imprévu, pas de sucre. Hebdomadaires (lundi → dimanche) :
  3 séances de gainage, 1 pesée + tour de taille, 1 défi légume.
- Jokers de série : +1 pour 7 jours validés d'affilée sur une habitude quotidienne,
  ou 4 semaines réussies d'affilée sur une hebdomadaire. Réserve commune, max 3.
  Un jour (ou une semaine) raté consomme un joker automatiquement s'il en reste :
  la série est conservée sans +1. Sans joker : série à 0, record conservé.
- Jokers sucrés : 2 par semaine, remis à 2 le lundi, non cumulables. Un joker sucré
  déclaré valide la journée « pas de sucre ».
- Gain de joker : il faut 7 vrais jours validés (ou 4 vraies semaines) d'affilée. Un jour ou
  une semaine sauvé par un joker remet ce compteur à 0 sans casser la série. Un joker gagné
  quand la réserve est à 3 est perdu.
- Bilan hebdomadaire arrêté le lundi à 12:00 (même rattrapage que les jours).
- Mode pause : 14 jours par année civile par défaut (réglable). Séries gelées, aucun joker
  consommé. Semaine en partie en pause : gainage au prorata (⌈3 × jours actifs / 7⌉),
  pesée et défi légume dus seulement s'il reste au moins 4 jours actifs, sinon semaine gelée.
- Anneau de l'écran Aujourd'hui : les 4 cases quotidiennes, plus gainage et pesée seulement
  les jours où ils sont prévus (x/4 à x/6). Le volley n'y compte pas.
- Sauvegarde (lot 6) chiffrée sur le téléphone avec une phrase secrète que le serveur ne
  connaît jamais.
- Le volley ne compte pas comme séance de gainage : c'est une case à part.
- Progression des séances : tout « réussi » → +5 s de maintien ou +1 répétition à la
  prochaine séance du même type ; « trop dur » → la valeur ne bouge pas.

Ces règles sont le cœur de l'app : toute modification de `packages/core` passe par des
tests, cas limites compris (minuit, changement d'heure, semaine à cheval sur deux mois,
rattrapage à 11:59 puis 12:01, joker gagné et consommé le même jour, pause qui chevauche
une semaine).

## Design

Un seul thème, clair. Valeurs reprises des maquettes :

| Jeton | Valeur | Usage |
| --- | --- | --- |
| `bg` | `#F4F6F9` | fond d'écran |
| `surface` | `#FFFFFF` | cartes |
| `border` | `#E3E8EF` | bord des cartes |
| `divider` | `#EEF1F5` | séparateurs entre lignes |
| `ink` | `#14213D` | texte principal |
| `muted` | `#5B6B82` | texte secondaire |
| `primary` | `#2F5FD0` | actions, sélection, onglet actif |
| `primary-soft` | `#EAF0FC` | fonds teintés bleus |
| `success` | `#2F9E6B` (texte : `#23805A`) | validé, légumes |
| `success-soft` | `#E6F4EC` | badges légumes |
| `sugar` | `#C26A24` (texte : `#A9561A`) | jokers sucrés, alertes douces |
| `sugar-soft` | `#FDF0E5` | badges défi légume |
| `unchecked` | `#C9D2DE` | cercle non coché |

- Polices : Manrope 800 pour les titres, Inter pour le reste (400 à 700).
- Rayons : 16 px pour les cartes, 12 px pour les champs et vignettes, 999 px pour les pastilles.
- Mise en page : marges latérales de 20 px, 14 px entre les sections, groupes nommés
  (titre 13 px gris) contenant une carte blanche avec des lignes séparées par un trait fin.
- Cibles tactiles d'au moins 44 px. Texte avec un contraste d'au moins 4,5:1.
- Icônes : SVG au trait (stroke 2), jamais d'emoji.
- Toutes les actions du quotidien sont en bas de l'écran, atteignables au pouce.
- Respecter `prefers-reduced-motion` pour toutes les animations.

## Conventions

- Textes de l'interface en français, code et noms de variables en anglais.
- Composants React fonctionnels, état local + un store léger (Zustand) si nécessaire.
- Pas de nouvelle dépendance lourde sans raison ; préférer les API du navigateur
  (Wake Lock, Vibration, Notifications, Web Push).
- Jamais de secret dans le dépôt : tout passe par des variables d'environnement
  (voir `.env.example`). Le jeton Mealie reste côté serveur.
- Aucune donnée de santé envoyée à un service tiers.
- Petits commits, un lot du plan à la fois. Lancer les tests avant de dire qu'un lot est fini.

## Variables d'environnement (serveur)

```
APP_ORIGIN=https://tonus.rataxes.fr     # aussi le domaine des passkeys : ne plus le changer
APP_PASSWORD_HASH=       # pnpm --filter @tonus/server hash-password
MEALIE_URL=https://mealie.rataxes.fr
MEALIE_TOKEN=            # jeton d'un utilisateur Mealie dédié à l'app
SESSION_SECRET=          # au moins 32 caractères
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:<ton-email>
DATA_DIR=/data           # base SQLite du serveur (sessions, passkeys)
BACKUP_DIR=/data/backups
TRUST_PROXY=1            # nombre de reverse proxies devant le serveur
TZ=Europe/Paris
```

Compte unique : connexion par mot de passe (haché dans `APP_PASSWORD_HASH`), puis passkey
enregistrée depuis l'app. Session de 1 an glissant, cookie `httpOnly`, `SameSite=Strict`,
limité à `/api`. Toute requête `/api` qui modifie quelque chose doit porter
`Origin: APP_ORIGIN`. Toutes les routes `/api` exigent une session, sauf celles marquées
`config: { public: true }`.

## Mealie

- Instance à mettre à jour en v3.33 (ou plus) avant d'écrire l'intégration.
- La documentation de l'API est activée sur l'instance (`<MEALIE_URL>/docs`) : vérifie
  chaque route et chaque schéma là-bas plutôt que de les deviner.
- Le backend expose des routes simples au front (`/api/menus/week`, `/api/recipes`,
  `/api/menus/:date/:slot`, `/api/recipes/:id/cooked`) et traduit vers l'API Mealie.
- Tags Mealie utilisés : « riche en légumes », « défi légume », « protéines », « snack prévu ».

## Commandes (à créer au lot 0)

```
pnpm install
pnpm dev          # front + serveur en parallèle
pnpm test         # Vitest sur tous les paquets
pnpm build
docker compose up -d --build
```

## Hors périmètre de la V1

Points d'expérience, niveaux, badges, heatmap, saisons, analyse photo des repas,
comptage des calories, montre et podomètre, multi-utilisateur, commande Carrefour
sans validation humaine.
