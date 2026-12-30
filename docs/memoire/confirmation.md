# Confirmation : carte « I'm going » à partager
En cours : à fusionner dans `main` sur accord du propriétaire. Photo du client sur la carte : dans `DEV/vente-billets` et `migrate-new-site` (`bc85834`, 30 déc. 2026). Reste : l'essayer sur un vrai Samsung, un iPhone et dans le navigateur d'Instagram.

- 30 déc. 2026 : le propriétaire veut que le client puisse mettre une photo de sa galerie, puis demande 1 000 scénarios pour trouver et corriger ce qui casse.
- Fichiers : `assets/site/carte-story.js` (dessin, lecture et cadrage de la photo, gestes), `assets/site/commande.js` (`story`), `commande.mjs` (interrupteur `carte_perso`), textes `commande.story_*`. Essais : `tests/confirmation-photo.test.mjs`.
- La photo ne quitte jamais le navigateur : aucun envoi, aucun stockage. Elle disparaît si la page est rechargée.
- Avec sa photo : « I'm going » sans prénom par défaut (réglable), JPEG au lieu de PNG (plus rapide à préparer).
- Pièges trouvés : une image prête devient fausse dès qu'un réglage change (`fichier = null`) ; ne jamais attendre `clipboard.writeText` (certains navigateurs ne répondent pas) ; la barre de boutons doit être enfant direct de `.cmd-dlg-s` pour rester collée en bas ; navigateur intégré d'une appli sans partage : l'image s'affiche, à garder en appuyant dessus.
- Mesure : `story_photo` (photo ajoutée), `story_share` avec `photo: own | site`.
