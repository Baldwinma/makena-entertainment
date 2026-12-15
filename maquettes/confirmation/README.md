# Maquette page de confirmation de paiement (v2)

Maquette HTML autonome, mobile first (390 px), de la page affichée après le paiement Stripe (checkout-success). Les images et les QR codes sont intégrés dans `index.html`.
Aucun fichier existant du site n'est modifié.

- `index.html` : maquette finale.
- `sources/body.html` : balisage, données d'exemple (`EV`, `ORD`, `TRIP`, offres `UP`) et script de rendu. `sources/mk.py` assemble `index.html`.
- `sources/qr.gen.js` : QR codes SVG des 3 billets d'exemple, produits par `sources/qr.js` (`npm i qrcode@1.5.4`, puis `node qr.js`). Ils pointent vers `https://makenaevents.com/ticket?ticket=<code>`.
- `qa/qa.js` : 3 états × 390 et 1440 px (débordement, erreurs, fichier calendrier, QR). `qa/qa2.js` : parcours des boutons (offre, parrainage, renvoi d'e-mail, paiement du solde) et événements de suivi. Les captures vont dans `qa/shots/`.

Reconstruire : d'abord la page voyage (`../voyage/`, voir son README : elle produit `sources/src.html` et `sources/assets.css`), puis ici dans `sources/` : `python3 mk.py`.

## Trois états (`?state=`)

1. Billets (par défaut) : « You're in », e-mail masqué avec « Resend », billets en carrousel (un QR par personne, code au format réel `MKN-XXXXXXXX-01`, statut Valid, titulaire), Wallet, calendrier (.ics), PDF, puis une seule offre et les 3 étapes.
2. `trip` (acompte d'un voyage) : place réservée, récapitulatif (payé, solde, échéance), une offre d'option, étapes avec le groupe WhatsApp et « Pay now, pick your room first ».
3. `loading` : paiement en cours de confirmation (le webhook n'est pas encore traité), billet fantôme, message si l'attente dure.

## Conversion

- Une seule offre après l'achat, payée avec la carte déjà utilisée, en deux taps (ajouter, puis confirmer) avec Annuler.
- Parrainage : lien personnel, $10 de réduction pour l'ami, $10 remboursés à l'acheteur, plafond $50. WhatsApp en premier.
- Communauté WhatsApp avec un bénéfice clair (alertes le jour J, accès en avant-première).
- Pas de réattribution de billet : la FAQ indique d'envoyer la capture du billet à l'ami qui vient avec soi. Pas de revente ni de transfert.

## Suivi du parcours

Événements poussés dans `window.dataLayer` : `upsell_view`, `upsell_click`, `upsell_confirm`, `resend_email`, `referral_copy`, `referral_whatsapp`, `referral_share`, `whatsapp_community`, `balance_pay_click`, `balance_pay_now`.

## Données simulées

Commande, montants, carte, offres, code de parrainage et compteur sont inventés. Wallet, PDF, paiement en un clic et renvoi d'e-mail affichent seulement un message.
Sur le vrai site, il faudra : garder le moyen de paiement chez Stripe pour le débiter de nouveau (offre et solde), une table des codes de parrainage, et renvoyer l'e-mail de billets. La forme des données suit `get-checkout-session` (`order` + `tickets`).
