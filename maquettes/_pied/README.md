# Pied de page v3 « le vinyle » (partagé par les 11 maquettes)

Un disque Makena tourne quand le pied de page est à l'écran. Les liens sont des morceaux :

- **Face A** : Events, Festival, Trips, My tickets.
- **Face B** : FAQ, Contact us, Ambassadors.

Le bras de la platine se pose sur le lien survolé ou sélectionné au clavier, et « Now playing » affiche son nom. Le slogan fait le tour de l'étiquette.

En dessous : la liste d'invités (−10 %), Instagram / WhatsApp / Eventbrite, les mentions légales et « Back to top ».

## Fichiers

- `pied.html` : le balisage. `{TOP}` est l'ancre du haut de page ; `{NOGL}` ajoute `vy-nogl` quand la liste d'invités est retirée.
- `pied.css` : les styles. Toutes les classes et tous les id sont préfixés `vy` pour qu'aucune page ne les écrase. Les couleurs et les polices sont redéfinies sur `footer.vy`.
- `pied.js` : le script, autonome. Il contient :
  - le bras et « Now playing » ;
  - le disque qui ne tourne que si le pied de page est visible ;
  - le formulaire (validation à la sortie du champ et à l'envoi, effacée pendant la saisie) ;
  - le suivi `dataLayer` (`footer_track`, `footer_social`, `footer_email`, `footer_signup`) ;
  - les messages « (mockup) » pour les liens `#` ;
  - une marge en bas quand la barre collante `.sb` est visible.
- `pose.py` : copie le bloc dans la source de chaque page, entre `<!--PIED-->` et `<!--/PIED-->`.

## Modifier le pied de page

1. Modifier uniquement les fichiers de `_pied/`, jamais le bloc copié dans une page.
2. Lancer `python3 maquettes/_pied/pose.py`.
3. Reconstruire les pages (voir le README de chaque page).

## Pages sans liste d'invités

- **accueil** : la section « Get on the list » fait déjà l'inscription.
- **inscription** : c'est la page d'inscription.
- **confirmation** : le visiteur est déjà client.

## Choix

- Plus de ligne sur les remboursements dans le pied de page : elle est dans la FAQ et dans la politique de remboursement.
- Le disque reste fixe si l'option « réduire les animations » est active.
- Toutes les zones cliquables font au moins 44 px.
