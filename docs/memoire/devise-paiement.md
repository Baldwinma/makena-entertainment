# Devise du paiement (euros, dollars aux États-Unis)
En cours : à fusionner : code fini sur la branche à part `DEV/paiement-devises` (partie de DEV `1c24700`), absente de `DEV/vente-billets`, `migrate-new-site` et `main`. Reste : réponse de Stripe, puis accord du propriétaire.

**RÈGLE DU PROPRIÉTAIRE : ne jamais fusionner cette branche (ni DEV, ni migrate, ni main) sans son accord donné pour elle. Un « oui » à « DEV dans migrate » ou « migrate dans main » ne la comprend pas. À chaque demande de fusion, lui demander à part s'il veut aussi la partie paiements ; d'abord migrate, main ensuite.**

- 2027-01-01 : décision du propriétaire : développer, garder en branche, ne fusionner qu'avec son accord complet (règle ci-dessus).
- 2027-01-01 : acheteur aux États-Unis : dollars (Klarna et Cash App ne marchent qu'en dollars) ; tous les autres : euros, comme affiché. Pays pris dans la connexion (en-têtes Netlify `x-country`, `x-nf-geo`), fuseau du navigateur à défaut. Avant, tout fuseau `America/` passait en dollars (Canada, Brésil compris) : c'est encore le cas dans DEV, migrate et main.
- Réglage : Admin › Billetterie › destination › « Devise du paiement » (`site:paiement-devises`, `lib/paiement-devise.js`, `assets/admin/billets-devise.js`) : interrupteur et marge de 0 à 5 %. Sans réglage : dollars aux États-Unis, sans marge. Réglage illisible : euros.
- Le panier annonce le montant en dollars avant de payer (`paiement-fois-apercu`, texte `en_dollars`). Les codes promo marchent aussi en dollars. Plusieurs fois et groupes : en euros.
- À vérifier sur l'aperçu avant `main` : Netlify donne bien le pays aux fonctions.
- Recevoir des euros demande aussi un compte en euros accepté dans Stripe : hors du code. Tests : `paiement-devise`, `admin-paiement-devise`, `panier-fois`.
