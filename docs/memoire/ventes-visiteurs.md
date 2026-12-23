# Ventes : visiteurs et parcours d'achat
En cours : branche `travail` (poussée sur `DEV/vente-billets`), à fusionner ; reste : nouvelle page Ventes en maquette, à choisir par le propriétaire.

- 2026-12-23 : nouvelle page Ventes demandée (« mieux, avancé, premium ») : maquette d'abord, code après choix.
- 2026-12-23 : compteur du site sans cookies ni Meta (visites par page, ajouts au panier, paiements ouverts, achats, provenance, billets ajoutés). Lu dans Admin › Ventes › Dashboard › Visiteurs, période du haut. Envoi : `assets/socle/mesure.js` ; réception : `netlify/functions/passages.mjs` ; calcul : `lib/site/passages.mjs` ; écran : `assets/admin/ventes-visiteurs.js`. Appareil connecté à l'Admin et robots : jamais comptés.
