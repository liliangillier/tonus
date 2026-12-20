# Premier message à envoyer à Claude Code

Ouvre Claude Code à la racine du dépôt (là où se trouvent `CLAUDE.md` et `docs/`),
passe en mode plan (Maj + Tab jusqu'à « plan mode »), puis colle ce message :

---

Lis `CLAUDE.md`, puis `docs/cahier-des-charges.md` et `docs/plan-v1.md`. Jette un œil aux
maquettes dans `docs/maquettes/` pour comprendre le style visuel.

On commence par le lot 0 (socle) du plan. Propose-moi d'abord ton plan détaillé pour ce
lot : structure des dossiers, dépendances que tu comptes ajouter et pourquoi, et l'ordre
des étapes. Signale tout ce qui te paraît flou ou contradictoire dans les documents avant
de commencer. Attends ma validation avant d'écrire du code.

---

Pour les lots suivants, un message court suffit, par exemple :

> Lot 1 du plan. Commence par écrire les tests des règles métier à partir du cahier des
> charges, montre-moi la liste des cas testés, puis implémente jusqu'à ce que tout passe.

Conseils :

- Un lot par conversation, et `/clear` entre deux lots pour repartir avec un contexte propre.
- Demande à Claude Code de lancer `pnpm test` à la fin de chaque lot.
- Si une règle doit changer, mets d'abord à jour le cahier des charges et `CLAUDE.md`,
  puis demande la modification du code.
