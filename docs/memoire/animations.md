# Animations de l'accueil
En cours : rien

- 2026-12-23 : optimiser sans rien perdre à l'œil. Règle : seulement `transform` et `opacity`, et pause hors de l'écran (classe `.dort`, posée par `assets/accueil/accueil.js`).
  Lumière du haut : fenêtre ronde déplacée, image fixe à l'intérieur (`.hb .l1 em`), `--x`/`--y` sans unité. Bordures `.bd` : deux `<i>` (net, flou) dont le dégradé tourne. Égaliseur : `scaleY`.
  Mesure en haut de page : dessin 1 688 → 164 ms par seconde à 390 px, 1 900 → 245 à 1280 px. Tests : `accueil-animations`, `accueil-lumiere`.
- Reste possible : l'avion des chiffres clés (animation SVG) recalcule son petit dessin à chaque image, seulement quand il est visible.
