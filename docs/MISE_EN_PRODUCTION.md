# Mise en production du site

## Variables Netlify

- `UNSUBSCRIBE_SECRET` : 32 caractères aléatoires, à générer par le propriétaire (24 minimum). Sans elle, aucun lien de désinscription n'est généré et tout envoi marketing (blasts, segments, brouillons des agents) est refusé avec l'erreur `unsubscribe_not_configured`. Ne jamais l'écrire dans le dépôt ni dans une conversation.

## Consentement au paiement

- Le panier propose la case « I don't want MAKENA news by e-mail », décochée par défaut. Cochée, l'acheteur est désinscrit des e-mails marketing à la confirmation Stripe (métadonnée `mk_news = '0'`). Les e-mails transactionnels (billets, échéances) ne sont jamais filtrés.
- Au premier paiement confirmé après le déploiement, `app_settings` `site:consentement:depuis` reçoit la date du jour, une seule fois.

## Avant le déploiement de production : empreintes des fichiers

`_headers` sert `/assets/site/*` en `immutable` pendant un an, et les pages citent `panier.js?v=ea6aef9ae1` et `achat.css?v=de262fa0cd`. Sans nouvelles empreintes, les visiteurs qui reviennent gardent l'ancien panier, sans la case « pas d'actus ».
- Régénérer les empreintes `?v=` avec le générateur `outils/site/genere.mjs` (cité dans `_headers`), du côté de Baldwin, puis déployer les pages régénérées avec les fichiers modifiés.
- Ce générateur n'est pas dans ce dépôt : `outils/` n'existe pas dans cette copie et n'est pas ignoré par `.gitignore` (`git check-ignore -v outils` ne renvoie rien). Il vit donc ailleurs ou n'a pas été versionné ici.

## Limites connues

Seul le paiement du panier (`create-checkout-session.js`) porte la case et la métadonnée `mk_news`. Ces flux n'ont ni case ni `mk_news` : un acheteur qui passe par eux n'a pas de moyen de se désinscrire à ce moment-là (le lien de désinscription des e-mails marketing reste disponible).
- Paiement d'un séjour : `trip-booking-checkout.js`.
- Paiement d'un participant de groupe : `groupe-payer.js`.
- Demande de solde d'un séjour : `admin-trip-balance-request.js`.
