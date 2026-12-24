# Ventes : visiteurs et parcours d'achat
En cours : rien

- 2026-12-23 : jour des visites compté en temps universel, comme les ventes (avant : heure de Paris, visites du jour absentes juste après minuit).
- 2026-12-23 : entonnoir choisi par le propriétaire (image modèle) : quatre étages de verre aux couleurs du site, billets dorés qui tombent, ceux qui partent sortent sur le côté, grand billet au bout. Dessiné par le code : `ventes-entonnoir.js` (dessin), `ventes-entonnoir-calc.js` (mesures), `ventes-tunnel.js` (textes). Chiffres, barres et courbe vont de l'ancienne valeur à la nouvelle : `mouvement.js`. Rendu photo refusé.
- 2026-12-23 : entonnoir « beaucoup plus intéressant » demandé : 5 maquettes (cocktail, foule, 100 fils, vinyles, fuites), code après choix. Même jour : maquettes de toutes les autres pages Admin.
- 2026-12-23 : page Ventes codée selon `maquettes/ventes/v1` (cinq vues : Résumé, Visiteurs, Soirées, Commandes, Clients ; filtres et détails dans un panneau). Cadre : `assets/admin/ventes-tableau.js`, vues : `ventes-resume.js`, `ventes-visiteurs.js`, `ventes-soirees.js`, `ventes-commandes.js`, `ventes-clients.js`. Vrai entonnoir : `ventes-tunnel.js`.
- 2026-12-23 : achats de test retirés des chiffres (variable Netlify `SALES_TEST_EMAILS`, adresses jamais dans le dépôt) ; leur nombre est dit en bas de page.
- 2026-12-23 : nouvelle page Ventes demandée (« mieux, avancé, premium ») : maquette d'abord, code après choix.
- 2026-12-23 : compteur du site sans cookies ni Meta (visites par page, ajouts au panier, paiements ouverts, achats, provenance, billets ajoutés). Lu dans Admin › Ventes › Dashboard › Visiteurs, période du haut. Envoi : `assets/socle/mesure.js` ; réception : `netlify/functions/passages.mjs` ; calcul : `lib/site/passages.mjs` ; écran : `assets/admin/ventes-visiteurs.js`. Appareil connecté à l'Admin et robots : jamais comptés.
