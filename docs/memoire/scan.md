# Scan (Admin › Scan)

En cours : dans DEV et migrate (`53b7c22`), à fusionner dans main (accord du propriétaire à demander). Reste : essai sur un vrai téléphone avec un vrai billet.

- 2027-01-01 : scan immédiat validé par le propriétaire sur son téléphone (« Oui c'est rapide »).
- 2027-01-01 : « quand un billet est déjà scanné, tu mets l'heure » → écran « Déjà scanné » : heure en grand, il y a combien de temps, par qui, soirée, billet, achat, e-mail, code (`preuve` dans `scan.js`).
- 2027-01-01 : « le bouton allumer la caméra, on dirait du texte » → bouton plein cyan avec icône.
- 2027-01-01 : « si on touche sur l'écran seulement, ça part » → un toucher n'importe où ferme tout résultat, sans viser « Billet suivant ».
- 2027-01-01 : « Je veux que ce soit plus rapide, que dès qu'on met ça fasse directement » → scan immédiat, les 4 points acceptés.

## Comment ça marche
- **Réponse immédiate** (`scan-direct.js`) : `chercher` + `decider` répondent depuis la liste du téléphone, si elle a moins de 25 s (`FRAIS_MS`). Doute, billet inconnu, ancien billet sans identifiant ou liste trop vieille : le serveur décide, comme avant.
- **Confirmation derrière** : `fileEntrees` envoie l'entrée ; refus → écran rouge avec le nom, même par-dessus un autre billet vert. Réseau coupé → gardée dans `localStorage` (`mk-scan-attente`), renvoyée toutes les 3 s.
- **Refus tardif** : gardé dans `mk-scan-refus` tant que personne ne l'a lu ; il résiste 1 s (un toucher déjà parti ne l'efface pas), puis se ferme comme les autres.
- **Une seule entrée par billet** : garde `checked_in = false` dans `check-in-ticket`. Renvoi après coupure reconnu par la `marque` (microsecondes de `checked_in_at`), sûr même si deux portes ont le même compte.
- **Suivi des autres portes** : `GET check-in-ticket?eventId&depuis` toutes les 5 s (20 s sans scan depuis 10 min) ; garde aussi la fonction réveillée.
- **Serveur** : billet valable = une seule écriture, sans lire les réglages ni les pages.
- **Caméra** (`scan-lecteur.js`) : lecteur du téléphone (`BarcodeDetector`, QR seulement, image visible, mise au point continue) ; sinon html5-qrcode limité aux QR, chargé à l'ouverture de l'écran.
- Tests : `tests/scan-immediat.test.mjs`.
