# Tests (vitesse)
En cours : rien

- 2026-12-23 : suite avec reprise, `npm run suite` (`outils/tests/suite.mjs`, `trace.mjs`). Chaque test note les fichiers qu'il lit ; vert et rien de changé = pas relancé. Tout est relancé un autre jour, ou si les dépendances changent. Test : `suite-reprise`.
- 2026-12-23 : suite complète aussi sur GitHub à chaque envoi sur `DEV/vente-billets`, en 6 morceaux (`.github/workflows/tests.yml`), sans secret. Accord du propriétaire. Mesuré : 2 min 36 pour tout. Même police (Inter) que sur la machine de travail, sinon les largeurs de texte changent. Résultat : onglet Actions, ou `gh api repos/{owner}/{repo}/commits/{sha}/check-runs`.
- Gain mesuré de la reprise : changement de l'Admin 3,7 min, documents 0,3 min, contenu ou moteur des pages presque tout (11 min).
- Mesuré, sans intérêt : plus de 4 tests à la fois (processeur déjà à 96 %), navigateur partagé (-7 %). Refusé : couper les animations (-30 %, mais des tests ne vérifient plus rien).
- 2026-12-23 : les pages ouvertes par un test sont fermées à sa fin (`tests/aide.mjs`). Avant, elles restaient ouvertes et leurs animations saturaient le processeur : suite lente et faux échecs. Test : `aide-pages`.
- 2026-12-23 : la lumière du haut de l'accueil s'arrête une fois arrivée (`assets/accueil/accueil.js`), elle se redessinait sans fin. Test : `accueil-lumiere`.
- Un test ne dépend jamais de la vitesse de la machine : on pose l'état voulu puis on vérifie. Exemple : le bandeau de l'accueil change de couleur toutes les 5,5 s, le test pose lui-même chaque couleur (`tests/bandeau-lettres.test.mjs`).
- Avant la suite complète : `git fetch origin +refs/heads/DEV/vente-billets:refs/remotes/origin/DEV/vente-billets`, puis fusionner. Sans la forme longue, le repère local reste périmé.
