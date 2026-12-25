# Portimão 2027
En cours : line-ups à compléter quand le propriétaire donne les noms (ne rien inventer, TBA d'ici là).

- 2026-12-26 : VIP : un seul QR code pour la semaine, valable une fois par soirée (« One QR code per party » était faux ; pages enregistrées corrigées par `avecCodeVip`). Demande du propriétaire : enrichir les arguments du VIP ; les 8 avantages sont validés par lui et en place (entrée prioritaire, « Welcome drinks » sans quantité, bracelet, cadeau).
- 2026-12-23 : ventes ouvertes depuis le 2026-12-18, par défaut dans le dépôt (`ouverture` dans `donnees/pages/portimao.json`), modifiable dans Admin. Règle : `avecOuverture` dans `netlify/functions/lib/site/modeles/festival.mjs`. Tests : `ouverture`, `annonces`, `portimao-2027`.
- 2026-12-23 : mention « 18+ with photo ID » réglable par page (case `age_affiche`, décochée par défaut) ; elle ne reste que dans la FAQ. Reprise dans `DEV/vente-billets`. Test : `sans-mention-age`.
