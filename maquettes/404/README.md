# Maquette page 404 (v1)

Maquette HTML autonome, mobile first (390 px), de la page d'erreur (`404.html`, servie par `_redirects` : `/* /404.html 404`). But : qu'un visiteur perdu reparte vers une fête.
Aucun fichier existant du site n'est modifié.

- `index.html` : maquette finale.
- `sources/body.html` : balisage, liste des pages du site (`PAGES`) et script. `sources/e404.css` : styles propres à la page. `sources/mk.py` assemble `index.html`.
- `qa/qa.js` : script Playwright (390 et 1440 px, débordement, erreurs, suggestions sur 10 mauvaises adresses dont une piégée, liens, barre du bas, suivi). Les captures vont dans `qa/shots/`.

Reconstruire : d'abord la page voyage (`../voyage/`, voir son README : elle produit `sources/src.html` et `sources/assets.css`), puis ici dans `sources/` : `python3 mk.py`.

## Contenu

1. Grand « 404 » qui tombe en place, « Wrong door. The party's this way. », l'adresse tapée (affichée en texte, jamais en HTML).
2. « Did you mean » : la page la plus proche de l'adresse tapée (distance d'édition sur le nom de la page, plus un bonus pour les mots communs : dc, white, boat…). Rien n'est proposé sous un score de 0,55. Exemples : `/jamaika` → Jamaica 2027, `/dc-welcom-party.html` → Welcome Party, D.C., `/tickets` → My tickets.
3. Bouton « Back to the homepage ».
4. Prochaine soirée mise en avant (halo orange) avec « Get tickets ».
5. Quatre raccourcis : Events, Festival, Trips, My tickets ; puis FAQ et e-mail. Barre du bas vers la prochaine soirée.

Dans la maquette, `#p=/une-adresse` simule une mauvaise adresse. Sur le site, la page lit `location.pathname`.

## Suivi du parcours

Événements poussés dans `window.dataLayer` : `404_view` (adresse demandée, sans les paramètres, et page suggérée), `404_suggestion`, `404_home`, `404_next_event`, `404_tile`, `contact_email`, `header_events`, `sticky_bar`. Les adresses les plus vues montrent les liens cassés à rediriger.

## À vérifier

- La prochaine soirée (Welcome Party, 22 mai, dès $35) est inventée : sur le site, afficher la vraie prochaine date.
- `PAGES` est écrite à la main : l'ajouter à chaque nouvelle page du site.
