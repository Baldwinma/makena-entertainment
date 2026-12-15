# Maquette page événement (v1)

Maquette HTML autonome, mobile first (390 px), d'une page d'événement. Exemple par défaut : All White Boat Party (AfroPlusFest D.C.). Les images sont intégrées dans `index.html`.
Aucun fichier existant du site n'est modifié.

- `index.html` : maquette finale. La page sert de modèle pour toutes les soirées et toutes les villes : `index.html?city=douala`, `index.html?city=dc&e=8` (numéro de la soirée dans la semaine, à partir de 0).
- `sources/body.html` : balisage et script de rendu ; `sources/css2.css` : styles des releases et des tickets ; `sources/mk.py` : assemble et produit `index.html`.
- Les données viennent de la maquette festival : `../festival/sources/data4.js`. `mk.py` lit aussi `src4.html` (produit par `../festival/sources/mk4.py`) et `assets.css` (produit par `../festival/sources/assets.py`).
- `qa/qa.js` : script Playwright (4 cas à 390 et 1440 px, débordement, erreurs, ajout de tickets). Les chemins y sont à adapter.

## Contenu

1. Haut de page : retour au festival, photo, flyer, nom, date · heure · lieu, bouton tickets, partage.
2. Tickets : General et VIP montrent leurs releases (épuisée, en vente, suivantes), puis la description. La barre « % sold » n'apparaît qu'à partir de 80 % vendus. Aucune quantité restante n'est affichée. Compteur − / +, total, checkout.
3. Déroulé de la soirée (selon bateau, jour ou nuit) et DJ (exemple).
4. Lien vers les pass du festival (les pass ne sont pas recopiés) et les autres soirées de la semaine.
5. Infos pratiques, carte, FAQ (remboursement seulement si Makena annule ou reporte, selon `refunds.html` ; pas de revente sur Makena ; 18 ans et plus).

## Données simulées

Prix VIP et Table, releases, pourcentages vendus, DJ, déroulé, et tout ce qui concerne les villes autres que D.C.
Sur le vrai site, les pourcentages peuvent venir des capacités et des ventes déjà enregistrées (pas de nouvelle table Supabase).
