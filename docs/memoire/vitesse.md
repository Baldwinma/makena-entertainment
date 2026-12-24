# Vitesse du site
En cours : branche `travail` (poussée sur `DEV/vente-billets`), à fusionner ; photos de fond à la taille de l'écran. Reste : remesurer en ligne une fois dans `migrate-new-site`.

- 2026-12-24 : mesure en ligne (`deploy-preview-2`, téléphone moyen : 4G 150 ms / 1,6 Mb/s, processeur ÷ 4, médiane de 3), affichage du contenu principal : accueil 2,2 s, Portimão 1,3 s, une soirée 1,1 s, Links 0,9 s ; aucun décalage de page. Le stockage des photos n'était pas joignable pendant la mesure : les photos d'origine n'y sont pas comptées.
- 2026-12-24 : une photo envoyée depuis l'Admin n'est jamais posée en fond ni préchargée dans son fichier d'origine : `grande` (1600 px), `moyenne` (1200 px, téléphone), `reduite` (800 px, cartes) et `prechargerFond` dans `reduite.mjs` ; `prechargerImage` dans `tailles.mjs` pour une photo `<img>` (même version que l'image, jamais une seconde). Test : `photos-fond`.
