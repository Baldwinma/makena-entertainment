# Group trips (création, réservation, prix)
En cours : dans DEV (`DEV/vente-billets`), à fusionner ; `migrate-new-site` et `main` attendent l'accord du propriétaire. Reste : la liste des voyages à venir (noms, dates, chambres, prix), puis un essai réel dans l'Admin.

- 2026-12-30 : « il faudrait qu'on mette en place les groupes trip, parce qu'il y a des groupes trip qui vont arriver » :
  - Admin › Pages › Voyages › Ajouter un voyage : un seul formulaire (`assets/admin/voyage-form.js`). Liste d'intérêt, ou réservation tout de suite (page de réservation et séjour vendu créés avec, mêmes montants). Tout naît en brouillon ; publier le voyage met d'abord sa page de réservation en ligne.
  - Fiche d'un voyage en liste d'intérêt : « Ouvrir les réservations », même formulaire prérempli ; ses textes et le détail des chambres sont gardés.
  - Serveur : `lib/site/voyage-complet.mjs` (contenus, sans base) et `lib/site/admin-lots.mjs` (écriture). Fixer des prix demande le droit « reglages ».
  - Séjour « Masqué » dans Réglages : n'est plus payable (410) ; solde et e-mails des réservations déjà faites marchent toujours.
