# Mise en production du site

## Variables Netlify

- `UNSUBSCRIBE_SECRET` : 32 caractères aléatoires, à générer par le propriétaire (24 minimum). Sans elle, aucun lien de désinscription n'est généré et tout envoi marketing (blasts, segments, brouillons des agents) est refusé avec l'erreur `unsubscribe_not_configured`. Ne jamais l'écrire dans le dépôt ni dans une conversation.

## Consentement au paiement

- Le panier propose la case « I don't want MAKENA news by e-mail », décochée par défaut. Cochée, l'acheteur est désinscrit des e-mails marketing à la confirmation Stripe (métadonnée `mk_news = '0'`). Les e-mails transactionnels (billets, échéances) ne sont jamais filtrés.
- Au premier paiement confirmé après le déploiement, `app_settings` `site:consentement:depuis` reçoit la date du jour, une seule fois.
