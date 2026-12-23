# Tests (vitesse)
En cours : rien

- 2026-12-23 : les pages ouvertes par un test sont fermées à sa fin (`tests/aide.mjs`). Avant, elles restaient ouvertes et leurs animations saturaient le processeur : suite lente et faux échecs. Test : `aide-pages`.
- 2026-12-23 : la lumière du haut de l'accueil s'arrête une fois arrivée (`assets/accueil/accueil.js`), elle se redessinait sans fin. Test : `accueil-lumiere`.
- Un test ne dépend jamais de la vitesse de la machine : on pose l'état voulu puis on vérifie. Exemple : le bandeau de l'accueil change de couleur toutes les 5,5 s, le test pose lui-même chaque couleur (`tests/bandeau-lettres.test.mjs`).
- Avant la suite complète : `git fetch origin +refs/heads/DEV/vente-billets:refs/remotes/origin/DEV/vente-billets`, puis fusionner. Sans la forme longue, le repère local reste périmé.
