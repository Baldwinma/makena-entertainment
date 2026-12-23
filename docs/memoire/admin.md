# Admin (vitesse, remboursements, accès)
En cours : à fusionner. Branche `claude/admin-optimisation`, partie de `DEV/vente-billets`. Reste : accord du propriétaire, `npm run suite -- --tout`, puis un remboursement réel d'essai après la mise en ligne.

- 2026-12-23 : le propriétaire demande les cinq points (remboursements, démarrage, Ventes, accès, préparation de la mise en ligne), sans commit dans `main`.
- Remboursé réel : `latest_charge.amount_refunded` (lib `remboursement.js`, `dejaRembourse`). Un PaymentIntent n'a pas de champ `amount_refunded` : avant, l'admin affichait toujours 0. Stripe est relu juste avant de rembourser, refus 409 si l'écran n'est pas à jour. Tests : `remboursement-double`, `ventes-statut-inconnu`.
- Trace des remboursements faits dans l'admin : lignes `site:journal:remb:` de `app_settings` (lib `journal.js`), affichées sous la commande. Un remboursement fait dans Stripe n'a pas de trace ici.
- Connexion : 8 essais par adresse et nom, comptés dans la base (lib `limite-connexion.js`, lignes `site:connexion:`, effacées après 15 minutes). La limite de 30 par nom reste en mémoire : gardée en base, elle laisserait n'importe qui bloquer un compte. Test : `connexion-limite`.
- Un écran = un module chargé à l'ouverture (`ouvrirEcran` dans `admin.js`). Un texte `t('…')` doit être défini dans ce qui est chargé avec l'écran. Test : `admin-chargement`.
- Adresse versionnée `/assets/admin-v/<empreinte>/` (`outils/site/admin-versions.mjs`, `_redirects`, `_headers`) : après un changement dans `assets/admin`, lancer `node outils/site/genere.mjs`. `python3 -m http.server` ne connaît pas cette adresse : pour l'admin en local, `npm start`.
- Ventes : dernière vue gardée en mémoire de l'onglet du navigateur, jamais sur l'appareil ; onglets Voyages et Listes lus à leur ouverture. Pas de résumé enregistré dans la base : il pourrait montrer des montants faux. Test : `ventes-memoire`.
