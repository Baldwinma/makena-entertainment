# Carte « I'm going » (page de confirmation) — maquette retenue A4

Statut : **validée par le propriétaire le 2026-12-16, pas encore développée** (ne pas coder sans son feu vert).

Planche : `maquettes/2026-12-16-im-going-a4.png` (colonne « A4 Deux cases »).
Script de rendu : `maquettes/2026-12-16-im-going.mjs` (variable `S4`, rendu `CARTE(1, S4)`).

## Format
- Story 9:16 (export 1080 x 1920), billet sombre posé sur la couleur choisie, encoches et pointillés.

## De haut en bas
1. **Couverture de l'event en 3:1** (même recadrage que sur le site).
2. **Photo de la galerie**, collée sous la couverture, jusqu'au pointillé :
   - en haut, sur la photo : nom de l'event + `date · horaire · lieu` ;
   - en bas, sur la photo : nom surligné (étiquette de la couleur choisie, légèrement penchée) puis `IS GOING` ;
     nom masqué → `I'M GOING`.
3. **Pointillé** avec deux encoches de la couleur choisie.
4. **Talon crème en deux cases** (A4) :
   - case gauche : logo `images/logo-makena-2026.png`, ~46 px sur la carte de 270 px, peu de marge ;
   - pointillé vertical ;
   - case droite, textes calés en bas : `@makena_entertainment` (icône Instagram) puis `makenaevents.com`.
   - Pas de texte « MAKENA ENTERTAINMENT » : il est déjà dans le logo.

## Réglages sous la carte
- Interrupteur « Show my name » (activé par défaut).
- 5 couleurs : #219c9a, #e02c69, #f58423 (logo) ; #FBF7EF, #151515 (fonds du site).
- Bouton rond « New photo » : autre photo tirée au hasard dans la galerie.
- « Share to story » (partage natif image + lien), « Copy event link ».

## Admin (à prévoir)
- Interrupteur pour afficher ou masquer la carte.
- Galerie : choix de plusieurs photos (3:4 conseillé, sinon recadrage centré).

## Interdits
- Pas de QR code, pas de nom de famille, jamais de stock ni de quantité.

## Place dans la page de confirmation (demandée le 2026-12-16)
Ordre : merci + billet compact › propositions › Coming with friends? › **carte I'm going** › lien d'invitation.
La carte remplace la ligne « Share the event ». Petit titre « Your story », titre « Show you're going » (proposés, à valider).
Captures mobile : `maquettes/2026-12-16-confirmation-im-going-clair.png` et `…-sombre.png`.

## Page de confirmation : maquette 4 retenue (2026-12-16)
Remplace l'ordre ci-dessus. Planches : `maquettes/2026-12-16-confirmation-5-clair.png` / `-sombre.png` (colonne 4).
1. Merci : « Order confirmed », « Thank you, {prénom}! », phrase ville + e-mail.
2. **Billet avec talon** (une seule carte) :
   - haut : couverture 3:1, nom de la soirée, `date · horaire` puis `lieu · N tickets` sur 2 lignes (rien de coupé) ;
   - boutons contour « QR codes » et « Calendar » (nouveau : ajout au calendrier, fichier .ics) ;
   - pointillé avec encoches ;
   - talon : miniature de la carte I'm going (clic → fenêtre du bas, réglages de la carte), titre « Bring 4, party free » (proposé),
     4 points de progression « 1 of 4 friends booked », bouton plein « Share to story » ;
   - lien d'invitation `?i=code` + bouton copier.
   - La story porte le lien d'invitation : story et invitation fusionnées. Invitation coupée dans l'admin → talon sans points ni lien.
3. « Complete your {ville} week » : offres qui défilent, boutons « + Add » en contour.
4. « Coming with friends? » en ligne.
Règles : un seul bouton plein par écran, tous les titres même taille sur une ligne, bloc noir d'invitation supprimé.
Statut : **codée** (2026-12-16) avec la carte I’m going : `assets/site/carte-story.js`, talon dans `assets/site/commande.js`, tests `tests/confirmation-talon.test.mjs`. Réglages : Pages › checkout-success (carte, photos de la carte, invitation).
