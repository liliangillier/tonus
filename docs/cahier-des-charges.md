# Cahier des charges – Tonus, app résolutions 2027

Dec 20, 2026 · @Lilian

## Contexte et objectifs

L’app transforme les résolutions 2027 en un pointage quotidien de moins de 30 secondes, motivé par des séries avec jokers. Elle doit être prête le 1er janvier 2027.

Objectifs personnels :

- Avoir un ventre plus plat et perdre un peu de poids.
- Être mieux gainé pour jouer libéro au volley.

Freins à lever :

- Grignotage entre les repas.
- Pas assez de légumes.
- Trop de sucre.
- Difficulté à tenir une habitude sans côté ludique ni suivi automatique.

Principes de conception :

- On suit des comportements plutôt que le poids seul : on les contrôle au quotidien, pas le poids.
- Un écart ne fait jamais tout perdre : les jokers protègent les séries.
- Tout ce qui peut être automatisé l’est, à commencer par la pesée en V2.

Indicateurs de réussite, mesurés au bilan du premier mois :

- L’app est ouverte et la journée pointée au moins 9 jours sur 10.
- Les légumes sont validés au moins 5 jours sur 7.
- 3 séances de gainage par semaine, tenues au moins 3 semaines sur 4.
- Les temps de maintien progressent (planche, planche latérale).
- Le poids et le tour de taille suivent une tendance légèrement à la baisse, sans objectif chiffré.

## Périmètre et phases

Le projet avance en deux versions : une app web installable pour démarrer le 1er janvier, puis une app Android native qui récupère le poids automatiquement.

| Version | Plateforme | Contenu | Échéance |
| --- | --- | --- | --- |
| V1 | App web installable (PWA), sur l’écran d’accueil Android | Pointage quotidien, séries avec jokers, objectifs hebdo, séances guidées avec minuteur et poses fixes, pesée saisie à la main, rappels, sauvegarde | 1er janvier 2027 |
| V1.1 | Même app web | Menus de la semaine depuis Mealie et planification des repas dans l’app, mannequin animé pour les 8 exercices | 15 janvier 2027 |
| V2 | App Android native | Tout le contenu de la V1.1, plus la lecture automatique du poids via Health Connect | Proposée pour février–mars 2027, à confirmer |

Ce découpage garde pour le 1er janvier ce qui fait tenir les habitudes dès le premier jour. Les menus et les animations, plus longs à soigner, arrivent deux semaines plus tard.

Les données de la V1 doivent pouvoir passer dans la V2 sans ressaisie (voir Données et intégrations).

## Habitudes suivies

Quatre habitudes et un défi légume hebdomadaire, chacun avec une règle de validation simple que l’on peut cocher sans réfléchir. Les seuils sont des propositions de départ, modifiables dans les réglages.

| Habitude | Validée quand… | Cases à cocher | Rythme |
| --- | --- | --- | --- |
| Légumes | Une demi-assiette de légumes au déjeuner et au dîner | « Légumes midi », « Légumes soir » | Quotidien |
| Défi légume | Un légume jamais ou rarement cuisiné, préparé dans la semaine | « Défi légume fait » | Hebdomadaire |
| Sucre et grignotage | Aucun grignotage non prévu et aucun produit sucré, sauf joker sucré | « Pas de grignotage non prévu », « Pas de sucre » ou « Joker sucré utilisé » | Quotidien |
| Gainage et sport | 3 séances de gainage de 15 à 20 minutes par semaine ; entraînements et matchs de volley notés à part, sans compter comme gainage | Cochée automatiquement en fin de séance dans l’app, « Volley » | Hebdomadaire |
| Poids | Une pesée et une mesure du tour de taille par semaine, le même jour, le matin à jeun (mètre ruban au niveau du nombril) | Saisie du tour de taille ; poids saisi (V1) puis importé automatiquement (V2) | Hebdomadaire |

Un snack prévu à l’avance (yaourt, fruit, oléagineux) ne compte pas comme grignotage. Le % de masse grasse de la balance est enregistré mais n’est montré qu’en tendance, car il varie beaucoup avec l’hydratation.

## Mécanique de jeu : séries avec jokers

Chaque habitude a sa propre série, et les jokers empêchent un jour raté de la remettre à zéro. Pas de points, de niveaux ni de badges en V1 : la série est le seul moteur.

Règles proposées :

1. **Série quotidienne** : chaque jour validé ajoute 1 à la série de l’habitude.
2. **Série hebdomadaire** : pour le gainage, la pesée et le défi légume, la série compte des semaines réussies, du lundi au dimanche. Une semaine ratée consomme un joker comme un jour raté.
3. **Gagner un joker** : 7 jours validés d’affilée sur une habitude quotidienne, ou 4 semaines réussies d’affilée sur une habitude hebdomadaire, donnent 1 joker de série. La réserve est commune à toutes les habitudes, avec un maximum de 3.
4. **Utiliser un joker** : un jour raté consomme automatiquement un joker s’il en reste. La série est conservée mais n’augmente pas ce jour-là.
5. **Sans joker** : la série retombe à 0, mais le record reste affiché.
6. **Jokers sucrés** : 2 par semaine, renouvelés le lundi, non cumulables. Un plaisir sucré prévu et déclaré avec un joker valide quand même la journée « Pas de sucre ». Il ne couvre pas un grignotage imprévu : « Pas de grignotage » et « Pas de sucre » ont chacune leur série.
7. **Rattrapage** : on peut cocher la veille jusqu’à midi. Le bilan d’une journée (série, joker) n’est donc arrêté que le lendemain à midi.
8. **Mode pause** : pour une maladie, une blessure ou des vacances, on met l’app en pause depuis les réglages. Les séries sont gelées, sans consommer de joker, 14 jours par an par défaut, réglable.

Chaque écran de série affiche la série en cours, le record et les jokers disponibles.

*Diagram: Un jour raté ne casse la série que sans joker disponible (fin de journée · validation, jokers et série)*

Chaque jour à midi, l’app arrête le bilan de la veille pour chaque habitude : un oubli coûte un joker, pas la série.

## Saisie quotidienne et écrans

La saisie se fait en cases à cocher, en moins de 30 secondes par jour, depuis l’écran d’accueil de l’app.

| Écran | Rôle | Contenu |
| --- | --- | --- |
| Aujourd’hui | Écran d’ouverture, pointage du jour | Les cases du jour, les repas prévus aujourd’hui, la séance du jour, le bouton « Joker sucré », l’accès à la veille pour le rattrapage |
| Menus | Repas de la semaine depuis Mealie | Vue semaine, fiches recettes, mode cuisine (voir Menus de la semaine) |
| Entraînement | Séances de gainage guidées | Choix de la séance, mannequin animé, minuteur, progression (voir Module d’entraînement) |
| Séries | Motivation | Par habitude : série en cours, record, jokers disponibles |
| Semaine | Objectifs hebdomadaires | Gainage (x/3), défi légume, pesée, jokers sucrés restants |
| Poids | Suivi de tendance | Saisie de la pesée, courbe en moyenne glissante plutôt que les valeurs brutes |
| Réglages | Personnalisation | Seuils des habitudes, jour de pesée, heure du rappel, export et import des données |

Un rappel du soir (21 h par défaut) invite à cocher la journée. Le matin du jour de pesée, un second rappel invite à monter sur la balance.

## Design

L’app doit donner envie d’être ouverte : le design est validé sur maquettes avant de coder.

- **Maquettes d’abord** : les 3 écrans clés (Aujourd’hui, Menus, Séance) sont maquettés et validés avant le développement.
- **Style** : un seul thème clair (fond gris très clair, cartes blanches, bleu pour les actions, vert pour ce qui est validé, orange pour les jokers sucrés), une couleur d’accent, de grandes cartes avec photos pour les menus, une typographie lisible à bout de bras.
- **Micro-animations** : une case cochée, une série qui monte ou un joker gagné donnent un retour visuel immédiat. C’est le côté ludique de la V1.
- **Une main** : toutes les actions du quotidien sont atteignables au pouce, en bas de l’écran.

## Menus de la semaine

L’app affiche les menus planifiés dans Mealie, dans une interface plus visuelle que celle de Mealie. Mealie reste l’outil où l’on importe et range les recettes ; la semaine se planifie depuis l’app, ou en le demandant à Claude.

| Élément | Ce qu’il montre ou fait |
| --- | --- |
| Vue semaine | 7 jours en cartes, déjeuner et dîner, photo de la recette en grand, le jour même mis en avant |
| Planifier la semaine | Pour chaque repas vide, choisir une recette Mealie, filtrée par tags (légumes, défi légume, protéines) ; l’app écrit le planning dans Mealie. Un compteur indique combien de repas de la semaine valident l’habitude légumes |
| Planifier avec Claude | Claude peut proposer et enregistrer une semaine complète via le serveur MCP Mealie, en respectant les tags et le défi légume |
| Badges | « Légumes », « Défi légume », « Protéines », lus depuis les tags Mealie de la recette |
| Fiche recette | Photo, temps, ingrédients, puis un mode cuisine : grand texte, une étape à la fois, écran qui reste allumé |
| Bouton « Je l’ai cuisiné » | Marque la recette comme cuisinée dans Mealie et coche la case Légumes du repas si la recette porte le tag « riche en légumes » ; valide le défi légume si elle porte le tag « défi légume » |
| Repas sans recette | Les notes du planning Mealie (restes, resto) en carte simple |
| Courses | Lien vers la liste de courses Mealie de la semaine |

Tags à créer dans Mealie : « riche en légumes », « défi légume », « protéines », « snack prévu ».

Les courses restent en dehors de l’app : voir Courses Carrefour Drive.

## Courses Carrefour Drive

Claude remplit le panier Carrefour Drive à partir de la liste de courses Mealie ; toi, tu valides et tu paies sur carrefour.fr.

1. **Planning** : les recettes de la semaine sont planifiées dans Mealie et leurs ingrédients envoyés dans la liste de courses.
2. **Placards** : avant de lancer les courses, tu décoches dans Mealie ce que tu as déjà. Une liste « jamais à acheter » (sel, poivre, huile, épices) est toujours ignorée.
3. **Basiques** : une liste récurrente s’ajoute chaque semaine (yaourts, fruits, oléagineux pour les snacks prévus, œufs).
4. **Préférences** : marques, bio ou non, formats, notés une fois dans un fichier de préférences relu à chaque fois. Ils servent aussi à convertir les quantités (300 g de carottes donnent un sachet de 1 kg).
5. **Panier** : Claude cherche chaque produit dans ton drive et l’ajoute au panier avec le connecteur Carrefour.
6. **Validation** : tu relis le panier sur carrefour.fr, tu ajustes, tu choisis le créneau et tu paies. Claude ne passe jamais la commande.

Pour lire la liste Mealie, Claude a besoin du serveur MCP Mealie (projet communautaire) déployé à côté de Mealie. Une tâche programmée peut préparer le panier chaque dimanche.

## Module d’entraînement

L’app guide chaque séance de gainage avec un mannequin animé qui montre le mouvement, un minuteur et une progression automatique. Finir une séance coche « Gainage fait » sans saisie.

### Exercices

| Exercice | Cible pour un libéro | Format | Ce que montre l’animation |
| --- | --- | --- | --- |
| Planche | Anti-extension | Maintien | Corps aligné, respiration, ligne d’alignement tête-bassin-talons |
| Dead bug | Anti-extension | Répétitions par côté | Bras et jambe opposés qui s’allongent puis reviennent, dos plaqué au sol |
| Hollow hold | Anti-extension | Maintien | Corps en légère banane, bas du dos au sol |
| Planche latérale | Gainage latéral | Maintien par côté | Bassin haut, épaule au-dessus du coude |
| Pallof press | Anti-rotation | Répétitions par côté | Bras qui poussent l’élastique et reviennent, buste qui ne tourne pas |
| Planche Copenhague | Adducteurs, latéral | Maintien par côté | Jambe du dessus sur un banc, bassin aligné |
| Squat bulgare | Jambes, position basse | Répétitions par jambe | Descente contrôlée, genou avant aligné avec le pied |
| Fente latérale | Déplacements latéraux | Répétitions par côté | Poussée sur le côté et retour au centre |

### Séances

- **Séance A** : planche, dead bug, planche latérale, squat bulgare.
- **Séance B** : hollow hold, Pallof press, planche Copenhague, fente latérale.
- **Séance C, circuit libéro** : planche, Pallof press, fente latérale, planche latérale, dead bug.

Chaque séance dure 15 à 20 minutes en 3 tours. L’app propose A, B puis C dans la semaine. Les temps et répétitions de départ se règlent à la première séance.

### Minuteur et progression

- Écran de séance lisible téléphone posé au sol : animation en grand, temps restant, exercice suivant.
- Bip et vibration pour changer d’exercice et pour le repos ; l’écran reste allumé.
- À la fin de chaque exercice, un tap « réussi » ou « trop dur ».
- Tout réussi : la séance suivante ajoute 5 secondes de maintien ou 1 répétition. Trop dur : la valeur ne bouge pas.
- Un rappel sous chaque exercice : arrêter en cas de douleur dans le bas du dos.

### Animations avec mannequin

Chaque exercice est animé par un mannequin 2D dessiné en SVG, dans un style unique pour toute l’app.

- Le mannequin est un squelette articulé (tête, tronc, bras, avant-bras, cuisses, jambes). Chaque exercice est décrit par 2 à 3 poses clés, et l’app anime le passage d’une pose à l’autre.
- Pour les répétitions, l’animation suit le tempo de la séance (par exemple 2 secondes aller, 2 secondes retour). Pour les maintiens, la posture reste fixe avec une respiration légère.
- Les zones à contracter sont surlignées et les points clés de posture s’affichent sous l’animation.
- Le côté droit est le miroir du côté gauche, calculé automatiquement.
- Pas de vidéo ni d’image externe : les animations sont légères, fonctionnent hors ligne et n’ont pas de problème de droits.

Un mannequin 3D (Three.js) est écarté pour la V1 : il prendrait beaucoup plus de temps pour un gain faible sur des exercices au sol.

## Données et intégrations

Les données tiennent en sept entités simples, stockées sur le téléphone et exportables en JSON pour passer de la V1 à la V2.

| Entité | Champs principaux |
| --- | --- |
| Habitude | id, nom, rythme (quotidien ou hebdomadaire), seuil, active |
| Pointage | date, habitude, valeur (oui ou non), saisi le |
| Joker | type (série ou sucré), gagné le, utilisé le, habitude concernée |
| Pesée | date, poids en kg, tour de taille en cm, masse grasse en % (facultatif), source (manuelle ou Health Connect) |
| Exercice | id, nom, format (maintien ou répétitions), poses clés du mannequin, points clés de posture |
| Séance réalisée | date, séance (A, B ou C), par exercice : valeur cible et résultat (réussi ou trop dur) |
| Réglages | jour de pesée, heure du rappel, seuils, tempo et valeurs de départ des séances, jours de pause utilisés |

Les séries ne sont pas stockées : elles sont recalculées à partir des pointages et des jokers, ce qui évite les incohérences.

**Balance** : la Little Balance Connect-4 Classic (réf. 8353) envoie ses mesures en Bluetooth à l’application [Fitdays](https://www.ravate.com/beaute/accessoires-soin-du-corps/sante/peses-personne/85389736-pese-personne-impedancemetre-fitdays-cardio-connect-4-classic-little-balance-lb8464-3760240784647.html), qui peut synchroniser avec [Google Fit et Samsung Health](http://www.equiper-ma-cuisine.com/p/balance-impedancemetre-connecte).

- **V1** : le poids est recopié à la main depuis Fitdays, une fois par semaine.
- **V2** : Fitdays vers Health Connect, puis lecture par l’app Android (poids et masse grasse).

Il reste à vérifier dans les réglages de Fitdays que la synchronisation vers Health Connect est bien proposée : les fiches produit ne citent que Google Fit.

**Mealie** : l’app lit les plannings de repas, les recettes et la liste de courses via l’API REST de Mealie, en passant par son propre backend qui détient le jeton Mealie. Elle écrit deux choses : le planning de la semaine et le marquage « recette cuisinée ».

- L’app est servie sur ton propre domaine. Son backend relaie les appels à Mealie : pas de blocage CORS dans le navigateur, et le jeton ne quitte jamais le serveur.
- Les menus de la semaine sont mis en cache sur le téléphone, pour rester consultables hors ligne en cuisine.
- Si Mealie ne répond pas, l’app affiche le dernier planning en cache et le pointage continue de fonctionner.
- Le serveur tourne en Mealie v3.20.1 alors que la dernière version est la v3.33.0. Il faut le mettre à jour avant de développer, après une sauvegarde depuis l’administration de Mealie, et développer l’app sur la version à jour.
- Variable `BASE_URL` de Mealie à renseigner avec l’adresse publique : la page d’administration signale qu’elle n’est pas configurée.

## Exigences techniques

La V1 est une PWA qui fonctionne hors ligne et garde toutes les données sur le téléphone ; la V2 la reprend en Android natif.

| Exigence | V1 (web) | V2 (Android) |
| --- | --- | --- |
| Stack proposée | React + Vite + TypeScript, développé avec Claude Code, plus un petit backend Node (relais Mealie, notifications, sauvegardes, authentification) | Kotlin + Jetpack Compose |
| Installation | Ajout à l’écran d’accueil Android | APK installé sur le téléphone |
| Stockage | IndexedDB, sur l’appareil | Room (SQLite), sur l’appareil |
| Hors ligne | Oui, via service worker | Oui |
| Rappels | Web Push, envoyées par un petit service sur ton serveur | Notifications Android |
| Données de santé | Saisie manuelle | API Health Connect, lecture du poids et de la masse grasse |
| Migration | Export JSON | Import du JSON de la V1 |

Exigences communes :

- L’app s’ouvre en moins d’une seconde et un pointage complet prend moins de 30 secondes.
- Aucune donnée de santé n’est envoyée à un serveur tiers.
- Les règles de séries et de jokers sont isolées dans un module testé, réutilisable en V2.

Points d’attention techniques :

- **Rappels** : une PWA ne peut pas programmer seule une notification à 21 h quand elle est fermée. Il faut un petit service Web Push sur ton serveur, qui envoie les rappels du soir et du jour de pesée.
- **Sauvegarde** : les données vivent sur le téléphone, donc un téléphone perdu ou un cache vidé efface tout. L’app demande le stockage persistant au navigateur et envoie une sauvegarde chaque nuit sur ton serveur, avec restauration en un clic.
- **Hébergement** : l’app et son backend tournent en Docker sur ton serveur, sous ton propre domaine, en HTTPS (obligatoire pour une PWA).
- **Jeton Mealie** : il reste dans la configuration du backend, jamais sur le téléphone ni dans le code publié. Un utilisateur Mealie dédié à l’app limite les dégâts en cas de fuite.
- **Accès** : l’app a sa propre authentification, puisqu’elle est exposée sur Internet : un compte unique avec passkey (ou mot de passe), et une session longue pour ne se connecter qu’une fois par appareil.
- **Séance** : l’écran reste allumé grâce à l’API Wake Lock, et les bips fonctionnent téléphone en silencieux grâce à la vibration.
- **Tests** : les règles de séries, de jokers, de rattrapage et de pause sont couvertes par des tests unitaires, y compris les cas limites (minuit, changement d’heure, semaine à cheval sur deux mois).

## Hors périmètre de la V1

Pour tenir le 1er janvier, la V1 laisse de côté tout ce qui n’a pas été retenu, sans fermer la porte :

- Points d’expérience, niveaux et badges.
- Heatmap de régularité façon GitHub.
- Défis thématiques et saisons de 12 semaines.
- Analyse des repas par photo et IA.
- Comptage des calories.
- Synchronisation avec une montre ou un compteur de pas.
- Plusieurs utilisateurs et partage social.
- Commande Carrefour passée sans validation humaine.

## Jalons et planning

La V1 se développe la semaine du 21 décembre, passe quatre jours en rodage, puis démarre pour de vrai le 1er janvier 2027. La V1.1 ajoute les menus et les animations le 15 janvier.

*Chart: La V1 sort le 1er janvier, la V2 Android est proposée pour février et mars (planning · de décembre 2026 à mars 2027, V1, V1.1 et V2)*

Le rodage sert à tester les règles de séries sans enjeu. Les dates de la V2 sont une proposition, à ajuster après le bilan du premier mois.

## Décisions prises

| Sujet | Décision |
| --- | --- |
| Séries | Une série par habitude. « Pas de grignotage imprévu » et « Pas de sucre » sont deux séries distinctes |
| Joker sucré | Valide seulement « Pas de sucre », jamais un grignotage imprévu |
| Gain de joker de série | Il faut 7 vrais jours validés d’affilée (ou 4 vraies semaines réussies) : un jour ou une semaine sauvé par un joker remet ce compteur à zéro, sans casser la série. Un joker gagné quand la réserve est à 3 est perdu |
| Bilan hebdomadaire | Arrêté le lundi à 12:00, comme le bilan quotidien : une séance de dimanche peut être cochée jusqu’au lundi midi |
| Jours de pause | 14 par année civile, remis à 14 le 1er janvier ; chaque jour de pause est décompté sur son année |
| Semaine en partie en pause | Gainage au prorata : 3 × jours actifs / 7, arrondi au supérieur. Pesée et défi légume dus s’il reste au moins 4 jours actifs, sinon la semaine est gelée. Semaine entièrement en pause : gelée |
| Anneau de l’écran Aujourd’hui | Compte légumes midi, légumes soir, pas de grignotage, pas de sucre, plus le gainage et la pesée seulement les jours où ils sont prévus (x/4 à x/6). Le volley n’y compte pas |
| Sauvegarde chiffrée | Chiffrée sur le téléphone avec une phrase secrète choisie à la première sauvegarde ; le serveur ne la connaît jamais ; il faut la ressaisir pour restaurer sur un nouveau téléphone |
| Jokers sucrés | 2 par semaine |
| Tour de taille | Mesuré chaque semaine au mètre ruban, avec la pesée |
| Volley | Ne compte pas comme gainage : les séances de gainage se font en dehors des entraînements |
| Développement | Avec Claude Code, en React + Vite + TypeScript pour la V1 |
| Découpage | V1 le 1er janvier, V1.1 le 15 janvier |
| Planification des menus | Depuis l’app, ou en le demandant à Claude via le serveur MCP Mealie |
| Hébergement | Sur un domaine à toi, avec un backend qui relaie Mealie |
| Nom de l’app | Tonus |
| Domaine | `tonus.rataxes.fr`, en HTTPS. C’est aussi le domaine des passkeys : ne plus le changer une fois les passkeys enregistrées |
| Mealie | Mise à jour de la v3.20.1 vers la dernière version 3.x avant le développement |
| Authentification | Propre à l’app : passkey ou mot de passe, session longue |
| Matériel | Élastiques, canapé et tapis de sol : les 8 exercices sont faisables tels quels |
| Mode pause | 14 jours par an par défaut, réglable |
| Thème | Un seul thème |

## Questions ouvertes

- [ ] Fitdays synchronise-t-il bien vers Health Connect ? À vérifier dans l’app Fitdays avant la V2.
- [x] Nom définitif de l’app : « Tonus » (voir Décisions prises).
- [x] Quel nom de domaine pour l’app ? `tonus.rataxes.fr` (voir Décisions prises).
- [ ] Stack V2 : Kotlin + Jetpack Compose (proposé) ou Flutter ?
- [ ] Pour les courses : ta liste « jamais à acheter », tes basiques et tes préférences de marques.

Prochaine étape : les maquettes des 3 écrans clés (Aujourd’hui, Menus, Séance), puis le développement de la V1 avec Claude Code.
