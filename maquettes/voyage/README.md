# Maquette page voyage (template v2)

Maquette HTML autonome, mobile first (390 px), d'une page de voyage. La page est un modèle commun à tous les voyages : rien n'y est propre à Afriskii. Les images sont intégrées dans `index.html`.
Aucun fichier existant du site n'est modifié.

- `index.html` : maquette finale. Exemple par défaut : Afriskii Snow Weekend. `index.html?trip=paris` ouvre l'exemple Paris (en euros). Un petit sélecteur « Template » en haut sert seulement à la maquette.
- `sources/data.js` : une fiche par voyage (dates, lieu, formules, options, acompte, programme, galerie, logement, partenaire, infos pratiques, FAQ en plus). Ajouter un voyage = ajouter une fiche.
- `sources/body.html` : balisage et script de rendu. `sources/mk.py` assemble `index.html` ; `sources/assets.py` génère `assets.css` à partir de `images/`.
- `qa/qa.js` : script Playwright (Afriskii et Paris, 390 et 1440 px, débordement, erreurs, parcours de réservation et totaux). Les captures vont dans `qa/shots/`.

Reconstruire : d'abord le festival (`../festival/sources/` : `python3 mk4.py`, `python3 assets.py`), puis l'événement (`../evenement/sources/mk.py`, qui produit `src.html` dont la page voyage reprend l'en-tête et le CSS de base), puis ici dans `sources/` : `python3 assets.py`, `python3 mk.py`.

## Contenu

1. Haut de page : photo arrondie (sans silhouette de ville), nom, dates · lieu, « Reserve with $200 », partage.
2. Réservation en 3 étapes, la formule la plus vendue cochée d'office :
   - tableau « ce qui est inclus » par formule (la colonne choisie est surlignée) ;
   - cartes : paliers de prix pour la formule sans logement, « % sold / booked » seulement à partir de 80 % ;
   - qui vient (nombre de billets, « Just me / Me + 1 » avec la règle du colocataire, ou 1 personne) et options par personne ;
   - acompte ou paiement complet pour les formules avec logement.
   Récapitulatif clair « Your booking » (sur ordinateur, il reste visible à droite).
3. Programme par jour, galerie de la dernière édition.
4. Bande « Everything handled » : 4 étapes générées depuis l'acompte et la date du solde, logement (3 photos), partenaire (masqué s'il n'y en a pas).
5. Infos pratiques, carte, FAQ générée depuis la fiche (barème de remboursement des voyages selon `refunds.html`, 18 ans et plus, pas de revente sur Makena), pied de page.

## Données simulées

Paliers Tier 2 et Final, pourcentages, horaires, navette à $79, règle du colocataire, texte et logo du partenaire, photos de la galerie (autres soirées) et du logement (cases vides), toute la fiche Paris.
Dates Afriskii retenues : Feb 4–8, 2027 (4 nuits ; le 4 février 2027 est un jeudi).
