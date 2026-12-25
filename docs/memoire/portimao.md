# Portimão 2027
En cours : line-ups à compléter quand le propriétaire donne les noms (ne rien inventer, TBA d'ici là).

- 2026-12-25 : couleur d'un pass = couleur de son QR code (3X bleu, Elite orange, VIP or), la même en thème clair et sombre. Automatique (`couleurPass` dans `festival.mjs`) ; un choix fait dans l'Admin passe devant.
- 2026-12-25 : bloc 10% OFF masqué par défaut sur tout le site (case « Afficher le bloc 10% OFF » du contenu commun, champ `liste.affiche`). L'ancien champ `actif` est ignoré.
- 2026-12-26 : VIP : un seul QR code pour la semaine, valable une fois par soirée (« One QR code per party » était faux ; pages enregistrées corrigées par `avecCodeVip`). Demande du propriétaire : enrichir les arguments du VIP ; les 8 avantages sont validés par lui et en place (entrée prioritaire, « Welcome drinks » sans quantité, bracelet, cadeau).
- 2026-12-23 : ventes ouvertes depuis le 2026-12-18, par défaut dans le dépôt (`ouverture` dans `donnees/pages/portimao.json`), modifiable dans Admin. Règle : `avecOuverture` dans `netlify/functions/lib/site/modeles/festival.mjs`. Tests : `ouverture`, `annonces`, `portimao-2027`.
- 2026-12-23 : mention « 18+ with photo ID » réglable par page (case `age_affiche`, décochée par défaut) ; elle ne reste que dans la FAQ. Reprise dans `DEV/vente-billets`. Test : `sans-mention-age`.
