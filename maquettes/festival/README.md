# Maquette page festival (v4, multi-ville)

Maquette HTML autonome, mobile first (390 px), de la page festival AfroPlusFest. Les images sont intégrées dans `index.html`.
Aucun fichier existant du site n'est modifié.

- `index.html` : maquette finale (v4). Un sélecteur en haut change de ville : D.C., Paris, Portimão, Albania, Berlin, Douala. On peut aussi ouvrir directement une ville avec `index.html?city=paris`.
- `sources/data4.js` : une fiche par ville (dates, lieu, soirées, prix, devise, silhouette SVG, infos pratiques, FAQ en plus). Ajouter une ville = ajouter une fiche.
- `sources/body4.html` : balisage et script de rendu. `sources/src3.html` fournit l'en-tête et le CSS de base (v3).
- `sources/mk4.py` assemble `src4.html` ; `sources/build4.py` insère les séparateurs et les images pour produire `index4.html` ; `sources/assets.py` génère `assets.css` à partir de `images/`.
- `qa/` : scripts Playwright (6 villes à 390 et 1440 px, débordement, erreurs de page, parcours du choix des tickets). Les chemins de fichiers y sont à adapter.

Reconstruire (dans `sources/`) : `python3 assets.py`, `python3 mk4.py`, `python3 build4.py`.

## Choix des tickets des pass Trio et 5-Event

La carte du pass garde une hauteur fixe : des cases qui se colorent, les noms choisis (avec ×2, ×3) et un bouton.
Le bouton ouvre un panneau qui monte du bas : les soirées sont classées par jour, chacune a un compteur − / +.
Un pass peut viser une seule soirée plusieurs fois, plusieurs soirées, ou un mélange. Le bateau reste réservé au Full Fest Pass.

## Règles reprises

Non remboursable et pas de revente sur Makena : dans la FAQ et la politique de remboursement (plus de petite ligne sur les cartes).

## Données simulées

Seul D.C. reprend les vraies données (9 événements, flyers). Pour Paris, Portimão, Albania, Berlin et Douala, les dates, lieux, adresses, prix, chiffres et avis sont simulés, et les photos sont celles de D.C. réutilisées.
