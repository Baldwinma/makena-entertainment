# Fenêtre de paiement (cadre autour du formulaire Stripe)
En cours : 5 variantes du modèle 1 prêtes (`maquettes/paiement/v2/index.html`, A à E, branche `DEV/vente-billets`), choix du propriétaire attendu. Ensuite : coder dans `assets/site/panier.js` (`buildCheckoutModal`) et `achat.css`, couleurs et textes réglables dans l'Admin.

- 2026-12-25 : décision du propriétaire : modèle 1 « Le billet » choisi. Toute la fenêtre doit être le billet (côtés et bas compris), pas seulement le haut ; les variantes gardent la base du modèle 1.
- 2026-12-25 : décision du propriétaire : la fenêtre s'adapte à tout achat (une soirée, plusieurs, pass, panier mélangé, voyage), jamais dessinée pour une seule soirée.
- 2026-12-25 : décision du propriétaire : affiches, photos, logo, noms et prix des maquettes viennent du site en ligne makenaevents.com, pas des affiches provisoires du dépôt.
- 2026-12-25 : dans le formulaire Stripe intégré, seuls le fond, le bouton, la police et l'arrondi se règlent (`branding_settings`, API 2025-09-30.clover ou plus récente ; le SDK 18.5.0 ne les connaît pas). Le logo va dans notre cadre, pas dans le formulaire. Lisibilité du formulaire sur fond sombre : à vérifier en mode test.
