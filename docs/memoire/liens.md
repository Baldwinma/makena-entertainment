# Page Links (/links, lien en bio)
En cours : choix d'une maquette parmi A, B, C (`maquettes/liens/v2/index.html`), puis codage dans le modèle `liens` + Admin. Branche `DEV/vente-billets`. Fait : page isolée (à fusionner dans main).

- 2026-12-23 : page isolée, sans en-tête, menu ni pied de page (`seule: true` dans le modèle, lu par `rendu.mjs`). Le logo ramène au site. Titres sans le style « affiche ». Le bandeau cookies ne cache plus les réseaux. Test : `site-liens`.
- 2026-12-23 : l'ancien Linktree sert de modèle : un bouton direct par soirée, groupes WhatsApp, Snapchat. Ce qui manque aujourd'hui sur /links : soirées visibles sans ouvrir une carte, groupes par ville, Snapchat.
- 2026-12-22 : première version, maquette C (cartes qui se retournent). Pas de compte à rebours.
- Code : `netlify/functions/lib/site/modeles/liens.mjs`, `liens-auto.mjs`, `assets/site/liens.css`, `liens.js`, Admin `assets/admin/liens-lignes.js`.
