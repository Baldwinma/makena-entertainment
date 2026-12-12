# Maquette page d'inscription (v1)

Maquette HTML autonome, mobile first (390 px), qui remplace `sign-up.html`. Les images sont intégrées dans `index.html`.
Aucun fichier existant du site n'est modifié.

- `index.html` : maquette finale.
- `sources/body.html` : balisage, données d'exemple (code, soirées à venir `EVN`, avis, FAQ) et script. `sources/mk.py` assemble `index.html`.
- `qa/qa.js` : script Playwright (390 et 1440 px, débordement, erreurs, validation, échappement du prénom, état après inscription, événements de suivi). Les captures vont dans `qa/shots/`.

Reconstruire : d'abord la page voyage (`../voyage/`, voir son README : elle produit `sources/src.html` et `sources/assets.css`), puis ici dans `sources/` : `python3 mk.py`.

## Contenu

1. Haut de page : « Get 10% off your first party. », preuve sociale, formulaire (prénom, e-mail, choix optionnel « Where do you party? » : D.C., Portimão, Trips abroad), une ligne de consentement avec lien Privacy. Sur mobile, le bouton est visible sans défiler.
2. Après l'inscription, au même endroit : « Welcome, <prénom>. », code `WELCOME10` à copier, communauté WhatsApp, puis 2 à 3 soirées de la ville choisie pour utiliser le code tout de suite.
3. « What you get » (accès 48 h avant, 10 %, annonces de voyages), avis, FAQ, pied de page, barre du bas « Get my code » tant que le formulaire n'est pas visible et pas encore envoyé.

## Suivi du parcours

Événements poussés dans `window.dataLayer` : `header_cta`, `benefits_cta`, `sticky_bar`, `signup_error`, `signup_submit` (avec les villes), `code_copy`, `whatsapp_after_signup`, `event_after_signup`.

## Données simulées

Code, date de validité, nombre d'inscrits, soirées et avis sont inventés. L'envoi est simulé.
Sur le vrai site, `sign-up.html` envoie aujourd'hui prénom, nom, e-mail et téléphone à un Google Apps Script : il faudra n'envoyer que `firstName`, `email` et `cities`, et créer le code de réduction chez Stripe (10 %, première commande).
