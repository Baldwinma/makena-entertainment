# Fenêtre de paiement (cadre autour du formulaire Stripe)
En cours : maquettes v1 prêtes (`maquettes/paiement/v1/index.html`, branche `DEV/vente-billets`), choix du propriétaire attendu (1 à 5). Ensuite : coder dans `assets/site/panier.js` (`buildCheckoutModal`) et `achat.css`, couleurs et textes réglables dans l'Admin.

- 2026-12-25 : décision du propriétaire : la fenêtre s'adapte à tout achat (une soirée, plusieurs, pass, panier mélangé, voyage), jamais dessinée pour une seule soirée.
- 2026-12-25 : décision du propriétaire : affiches, photos, logo, noms et prix des maquettes viennent du site en ligne makenaevents.com, pas des affiches provisoires du dépôt.
- 2026-12-25 : dans le formulaire Stripe intégré, seuls le fond, le bouton, la police et l'arrondi se règlent (`branding_settings`, API 2025-09-30.clover ou plus récente ; le SDK 18.5.0 ne les connaît pas). Le logo va dans notre cadre, pas dans le formulaire. Lisibilité du formulaire sur fond sombre : à vérifier en mode test.
