# Fenêtre de paiement (cadre autour du formulaire Stripe)
En cours : à fusionner. Variante B codée sur `DEV/vente-billets` (cadre : `assets/site/panier.js` `ouvrirBillet`, `achat.css` `.bp*` ; voyage : `sejour.js`, `modeles/reservation.mjs` ; couleurs Stripe : `lib/fenetre-paiement.js` ; test : `tests/paiement-billet.test.mjs`). Reste : le propriétaire regarde le formulaire Stripe en thème sombre (mode test).

- 2026-12-25 : décision du propriétaire : variante B « La liasse » ; couleurs selon le thème du site (clair ou sombre), police du site quand c'est possible. Stripe ne propose ni DM Sans ni Unbounded : Be Vietnam Pro, la plus proche, dans le formulaire ; polices du site dans tout le reste.
- 2026-12-25 : si Stripe refuse les couleurs, le même paiement repart sans elles et le tour du formulaire redevient blanc. Interrupteurs : Admin › Réglages › Règles › Fenêtre de paiement (couleurs, affiches, billets derrière), textes dans Textes › Panier et Réservation.
- 2026-12-25 : un texte réglable presque sans mot fixe (« {a} to {b} ») attrape des phrases de la page dans l'aperçu Admin : garder le mot seul.
- 2026-12-25 : décision du propriétaire : modèle 1 « Le billet » choisi. Toute la fenêtre doit être le billet (côtés et bas compris), pas seulement le haut ; les variantes gardent la base du modèle 1.
- 2026-12-25 : décision du propriétaire : la fenêtre s'adapte à tout achat (une soirée, plusieurs, pass, panier mélangé, voyage), jamais dessinée pour une seule soirée.
- 2026-12-25 : décision du propriétaire : affiches, photos, logo, noms et prix des maquettes viennent du site en ligne makenaevents.com, pas des affiches provisoires du dépôt.
- 2026-12-25 : dans le formulaire Stripe intégré, seuls le fond, le bouton, la police et l'arrondi se règlent (`branding_settings`, API 2025-09-30.clover ou plus récente ; le SDK 18.5.0 ne les connaît pas). Le logo va dans notre cadre, pas dans le formulaire. Lisibilité du formulaire sur fond sombre : à vérifier en mode test.
