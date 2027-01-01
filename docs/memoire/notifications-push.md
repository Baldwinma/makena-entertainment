# Notifications push de l'Admin

Mots : push, notification, téléphone, alerte, vapid, service worker, release épuisée.

En cours : à fusionner (DEV/vente-billets). Reste : essai sur un vrai téléphone après la mise en migrate.

- 2027-01-01 : demande du propriétaire, notifications push par événement choisi (vente, release bientôt épuisée, inscrit…).

## Où
- Écran : Admin › Réglages › Règles › « Notifications sur ce téléphone » (`assets/admin/push.js`). Choix par téléphone, gardés tout de suite.
- Serveur : `netlify/functions/admin-push.js` (propriétaire), `lib/push.js` (envoi), `lib/push-messages.js` (textes FR/EN), `lib/push-stock.js` (release bientôt épuisée ou épuisée, vérifiée après chaque vente).
- Affichage : `admin/sw.js`. iPhone : seulement avec l'Admin posé sur l'écran d'accueil.
- Base : lignes `app_settings` : `site:push:abo:*` (téléphones), `site:push:vu:*` (déjà dit, effacé après 30 jours), `site:push:palier:*`, `site:push:seuil`, `site:secret:push` (clés créées seules). Aucune table, aucune variable Netlify.

## Règles
- Ordre : d'abord la commande, les billets et les e-mails, le push en dernier et court (`MAX_COURT_MS`).
- Un téléphone retiré ne revient pas seul (`renouveler` répond 404). Mot de passe changé : plus rien ne part vers ce compte.
- Jamais un mot tapé par un visiteur dans une notification.
- `prevenir` ne lève jamais et a une durée limite : ni un paiement ni une inscription n'en dépend.
- Jamais de nom, d'e-mail ni de téléphone de client dans une notification.
- Nouvel événement : l'ajouter à `EVENEMENTS`, à `GROUPES` et aux textes `pu_*`, puis l'appeler ; le test « branché quelque part » le vérifie.
