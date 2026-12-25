# Animations (accueil, site, Admin)
En cours : rien à coder ; animations, couleurs des pass et 10% OFF masqué dans `migrate-new-site` (`85931bc`), à fusionner dans main sur demande du propriétaire

- 2026-12-25 : pass : un seul bouton animé à la fois, celui de la carte à l'écran (favori par défaut ; PC : carte survolée). Classe `.pk-vue` posée par `passes.js`. Choix du propriétaire : l'onde (3X et Elite), l'or liquide avec étincelles (VIP, carte dorée).
- 2026-12-24 : toucher le vide ferme ce qui est ouvert (bulle, demi-écran, panneau), site et Admin. Admin : `auVide(noeud, fermer, sauf)` dans `ouverture.js` pour tout panneau sans `<dialog>` ; `sortieDouce` pour les dialogues. Un texte sélectionné jusque dehors ne ferme rien (site : garde unique dans `socle.js`).
  Voulu : « Créer une page » garde la saisie, un envoi de photo en cours n'est pas coupé, un bouton de la page ne replie pas la barre d'achat ; bandeau cookies et questions dépliées restent. Test : `clic-vide`.
- 2026-12-24 : tout ce qui s'ouvre ou se ferme est animé, site et Admin (Billetterie et Ventes comprises), sans ralentir le site : aucune bibliothèque, rien au chargement, immédiat en mouvement réduit.
  Admin : `ouverture.js` (`fermerDoux`, `sortieDouce`, `partir`, `montrer`, `<details>`) ; tout nouveau dialogue passe par là, jamais `close()` nu. Une page ouverte vient de la droite, le retour à la liste de la gauche.
  Site : fondu de page à page (`@view-transition` en ligne dans `<head>`, `rendu.mjs` : dans une feuille elle arrive trop tard), affiche d'une soirée qui s'agrandit jusqu'à sa page (`mk-affiche`), `/links` garde ses vagues ; dialogues en `mk-glisse` + `MK.fermer`, blocs avec `mkMontrer`.
  Exception voulue : le résultat du Scan reste posé d'un coup (vitesse à l'entrée). Mesure avant/après sur 4 pages : même affichage, 2 à 6 Ko de plus. Test : `ouvertures-animees`.

- 2026-12-23 : optimiser sans rien perdre à l'œil. Règle : seulement `transform` et `opacity`, et pause hors de l'écran (classe `.dort`, posée par `assets/accueil/accueil.js`).
  Lumière du haut : fenêtre ronde déplacée, image fixe à l'intérieur (`.hb .l1 em`), `--x`/`--y` sans unité. Bordures `.bd` : deux `<i>` (net, flou) dont le dégradé tourne. Égaliseur : `scaleY`.
  Mesure en haut de page : dessin 1 688 → 164 ms par seconde à 390 px, 1 900 → 245 à 1280 px. Tests : `accueil-animations`, `accueil-lumiere`.
- Reste possible : l'avion des chiffres clés (animation SVG) recalcule son petit dessin à chaque image, seulement quand il est visible.
