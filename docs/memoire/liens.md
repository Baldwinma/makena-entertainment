# Page Links (/links, lien en bio)
En cours : à fusionner. La vraie page `/links` suit la maquette v10 (Courant), clair et sombre, sur `DEV/vente-billets`. Reste : validation du propriétaire, puis dans Admin › Pages › Links les groupes par ville, Snapchat et la grande photo.

- 2026-12-23 : v10 validée et codée. Les trois rubans partent au-dessus du cadre (y = -24) : ils passent sous l'en-tête, aucun bout visible. Vedette = première destination en vente ; prix = catalogue, puis release en cours (`ticket-availability`) ; ventes fermées = « Get notified » sans prix ; groupes vides = lien WhatsApp des liens externes ; un lien déjà en bas n'est pas répété. Dessins : `modeles/liens-dessins.mjs`. Photos 3/4 par défaut : `images/liens/`. Le diaporama et les cartes qui se retournent sont retirés.
- 2026-12-23 : base = Courant ; photo entière au format 3/4, élargie vers la gauche ; groupe en carte posée sur le ruban, comme dans Ruban. Coder seulement après validation de v10.
- 2026-12-23 : appliquer aux 5 propositions les fonds, la police et l'architecture du site, en clair et en sombre. v9 : valeurs de `assets/socle/socle.css` (sable / noir, Unbounded + DM Sans + DM Mono, pilules orange / cyan, cartes Halo, pastille ronde des titres).
- 2026-12-23 : mélanger Biais et Vagues (v7), aux couleurs du logo Makena : magenta #E0007A, corail #FF3A46, orange #FF9A0A, turquoise #0DB4C6. v8 : 5 propositions.
- 2026-12-23 : « Portes » (v6) est la base retenue : deux blocs, billets puis groupe, soirées dessous, réseaux tout en bas. v7 : 5 versions plus poussées, autres couleurs, autres formes, chacune avec son ouverture animée.
- 2026-12-23 : v5 ne convainc pas. Repartir du vrai Linktree et l'améliorer : la fonction d'abord. Acheter un billet en premier, rejoindre le groupe en deuxième, tous deux visibles sans descendre ; rien de gauche à droite. v6 : 5 habillages de cette même structure, 3 soirées phares + « See all ».
- 2026-12-23 : v4 ne convainc pas. Règles : simple mais sophistiqué, pas de bloc 10 % OFF, ne pas montrer toutes les soirées de Portimão (trop d'un coup). v5 : 4 destinations, une idée forte par maquette.
- 2026-12-23 : v3 plaît, mais il faut trouver plus vite ; 5 maquettes v4 où les soirées se lisent dès le premier écran, effet waouh gardé.
- 2026-12-23 : A, B, C jugées pas assez poussées ; 5 maquettes v3 demandées, plus premium. Sources v3 : `base.html` + `app.js`, réunies dans `index.html`.
- 2026-12-23 : page isolée, sans en-tête, menu ni pied de page (`seule: true` dans le modèle, lu par `rendu.mjs`). Le logo ramène au site. Titres sans le style « affiche ». Le bandeau cookies ne cache plus les réseaux. Test : `site-liens`.
- 2026-12-23 : l'ancien Linktree sert de modèle : un bouton direct par soirée, groupes WhatsApp, Snapchat. Ce qui manque aujourd'hui sur /links : soirées visibles sans ouvrir une carte, groupes par ville, Snapchat.
- 2026-12-22 : première version, maquette C (cartes qui se retournent). Pas de compte à rebours.
- Code : `netlify/functions/lib/site/modeles/liens.mjs`, `liens-auto.mjs`, `assets/site/liens.css`, `liens.js`, Admin `assets/admin/liens-lignes.js`.
