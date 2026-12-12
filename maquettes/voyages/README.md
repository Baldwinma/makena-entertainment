# Maquette page liste des voyages (v2)

Maquette HTML autonome, mobile first (390 px), de la page qui liste les voyages. Les images sont intégrées dans `index.html`.
Aucun fichier existant du site n'est modifié.

- `index.html` : maquette finale.
- `sources/body.html` : balisage, données (`TL`, une entrée par voyage) et script de rendu. `sources/mk.py` assemble `index.html`.
- `qa/qa.js` : script Playwright (390 et 1440 px, débordement, erreurs, formulaire, filtre « Past trips », événements de suivi). Les captures vont dans `qa/shots/`.

Reconstruire : d'abord la page voyage (`../voyage/`, voir son README : elle produit `sources/src.html` et `sources/assets.css`), puis ici dans `sources/` : `python3 mk.py`.

## Contenu

1. Haut de page court (« Travel together. Party better. ») et filtre « Upcoming / Past trips » : sur mobile, le voyage en vente est visible sans défiler.
2. Cartes, une par voyage, selon l'état (`st`) :
   - `on` (en vente) : halo orange, toute la carte cliquable vers la page voyage, 3 pastilles (ce qui est inclus), « From » et « Reserve with », « % booked » à partir de 80 %, preuve sociale, « Coming solo? We match your roommate. » ;
   - `soon` (bientôt) : formulaire prénom + e-mail « Get first access » ;
   - `full` (complet) : même formulaire, « Join the waitlist » ;
   - `past` : « Sold out », 3 photos, lien vers les photos, puis « Next up ».
3. Après l'inscription : message avec le prénom, puis invitation à rejoindre la communauté WhatsApp. L'e-mail sert aux campagnes ; WhatsApp n'est proposé qu'ensuite, au clic de la personne.
4. Avis de voyageurs, bande « Never miss a trip » (WhatsApp en action principale, Instagram en secondaire), FAQ, pied de page, barre du bas vers le prochain voyage.

## Suivi du parcours

Chaque action importante pousse un événement dans `window.dataLayer` : `trip_card`, `interest_join`, `waitlist_join`, `whatsapp_after_list`, `whatsapp_community`, `instagram`, `sticky_bar`, `past_photos`. À brancher sur l'outil de statistiques.

## Données simulées

Tout est inventé pour la maquette : chiffres (réservés, inscrits, note, avis), voyage Portimão, photos (autres soirées).
Sur le vrai site, `netlify/functions/trip-interest.js` exige aujourd'hui prénom, e-mail, téléphone et pays : il faudra n'exiger que prénom et e-mail, et vérifier que `phone` et `country` de `trip_interests` peuvent être vides. Pas de nouvelle table.
Dates Jamaïque à confirmer : `trips.html` dit April 14–19, `jamaica.html` April 21–25 (la maquette prend 21–25, 4 nuits).
