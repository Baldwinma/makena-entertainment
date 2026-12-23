# Changements de DEV/vente-billets par rapport à main

Mis à jour le 16/12/2026.

- `main` : `13a274e`
- `DEV/vente-billets` : voir `git log` (sections 14 à 17 ajoutées)

Le commit `b71747e` (« DEV aligné sur main ») a le même contenu que `main`. Les 60 et quelques commits plus anciens qui le précèdent sont déjà dans `main`, par la fusion de migrate. Tout ce qui suit n'existe que sur DEV : **10 commits, 136 fichiers, +4 044 / −191 lignes**.

À la fin, la section « En cours » liste le travail pas encore poussé.

---

## 1. Page de confirmation et billets (836724e, 617807d)

- La page « paiement réussi » compte seulement les billets émis. La ligne de frais n'est plus comptée : avant, 2 billets affichaient « 3 ».
- Le nom de la soirée s'affiche sur chaque billet, sur la page de confirmation et sur la page billet.
- Le bouton « Book now » prend la couleur principale. « Add to cart » reste en contour.
- Le billet, l'e-mail, la page billet et la ligne Stripe portent le nom affiché sur le site, celui qu'on renomme dans l'admin. La base garde le nom du catalogue, pour les stocks et les remboursements.
- Le scan reconnaît la soirée par son identifiant. Les deux « Brunch & Day Party » (6 et 13 juin) ne se confondent plus. Les anciens billets sont toujours reconnus par leur nom.
- Les soirées Portimão 2027 apparaissent maintenant dans la liste du scan.

## 2. Mesure d'audience PostHog (0b7c8a3)

- Le script PostHog est hébergé sur le site, sans cookies, sur les serveurs européens. Il n'enregistre ni les sessions ni les clics automatiques.
- Il ne s'active que si la variable Netlify `POSTHOG_KEY` contient une clé de projet (`phc_…`).
- Le tunnel suivi : pages vues, `add_to_cart`, `checkout_start`, puis `purchase` (une seule fois par commande, avec montant et devise).

## 3. Paiement et stocks (e94caba, c6089ab)

- Un pass est refusé avant Stripe si une des soirées choisies est complète. Le message donne le nom de la soirée.
- Quand le paiement échoue, le message est clair et le panier est gardé. Le client voit « Try again » (panne) ou « Back to cart » (refus).
- Un billet devenu complet est retiré tout seul du panier, avec un avis.
- Les anciennes pages soirée archivées redirigent vers la destination, ouverte sur la bonne soirée (`#soiree-…`).

## 4. Admin : pass et remboursements (516335b)

- Un billet de pass annulé compte pour sa part du pass (prix ÷ nombre de soirées), et non pour le prix entier.
- Le détail d'une commande liste ses soirées : date, billets, billets scannés.
- La vue « une soirée » montre les commandes 3X Access et Elite qui l'ont choisie, avec la part de cette soirée.

## 5. Conversion (bc733d5)

- La FAQ liste les soirées, reprises automatiquement du programme.
- Les pass affichent le prix par entrée (sans frais) sous leur prix.
- Paris : « Get notified » ne demande que l'e-mail. Les inscrits sont dans Admin › Ventes › Listes.
- Pour une soirée complète, le client peut rejoindre une liste d'attente.
- Panier abandonné : un e-mail de relance part quand la session Stripe expire, seulement si le client a accepté les promotions.

## 6. Paiement groupé, un lien par ami (fdf79da)

- La page `/groupe` se crée depuis le panier, à partir de 2 billets. On y suit les parts. Chacun peut payer sa part ou celle d'un ami, et copier ou partager son lien.
- Les places sont bloquées 48 h au prix du moment, avec un rappel à 24 h.
- À la fin du délai, les parts payées gardent leur billet. Les autres places reviennent en vente. Aucun remboursement automatique.
- Une même place ne peut jamais avoir deux paiements ouverts en même temps.
- Admin › Ventes › Listes a un bloc « Groupes » (personnes, e-mail, statut).
- Il y a 4 e-mails modifiables dans Réglages, et les textes se changent dans Réglages › Textes.

## 7. Audit BeaverCheck et lots divers (6d76c1a)

Sécurité :

- Nouveaux en-têtes de page : Permissions-Policy, COOP, HSTS avec sous-domaines, Content-Language, et `form-action` dans la CSP.
- Le script du thème est écrit dans la page et autorisé par son empreinte. La CSP n'a aucun `unsafe-inline`.
- Plausible est servi depuis notre domaine (`/stats/`). La CSP n'a plus de script tiers.
- Le site a un `security.txt`. `favicon.ico` et l'icône iPhone utilisent le nouveau logo.

Référencement :

- Ajout de `og:site_name`.
- La description Google est coupée à 160 caractères.
- Chaque adresse du plan du site a sa date de mise à jour.

Vitesse :

- Les photos chargées dans l'admin sont réduites (800 px, et 1 600 px pour le haut de l'accueil).

Accessibilité :

- Le lecteur d'écran lit le même nom que le texte visible (carte Next, chiffres clés).
- Le site a une feuille d'impression.

Autres :

- Thème sombre : les cartes des guides, du groupe et de la FAQ (sur PC) sont corrigées.
- La bande défilante de l'accueil est oblique et suit le thème.
- Corrections demandées par le validateur.
- La source des pubs (UTM) est gardée sur la commande, et l'admin affiche les ventes par source.
- `/sign-up` passe par notre serveur. Apps Script n'est plus utilisé.

## 8. Docs (4991290)

- `docs/A-FAIRE-PROPRIETAIRE.md` liste ce que le propriétaire doit faire : PostHog, Apple/Google Pay, décisions à prendre, et les points de l'audit (renouvellement du domaine urgent, DMARC…).

---

## 9. Page de confirmation (aca5815, ca35855)

Confirmation selon la maquette 3.

- Message de remerciement au prénom du client (« Thank you, Keisha! »). Une seule phrase dit où il va, que ses billets sont prêts et qu'une copie est partie par e-mail.
- Billet compact (vignette QR, soirée, porteurs). Le bouton « Show QR codes » déplie les QR complets.
- Soirées à ajouter en défilement horizontal, avec un bouton « + Add · prix » aux couleurs du thème.
  - Elles viennent automatiquement de la même destination.
  - Quand la destination n'a plus rien à proposer, la page passe à la suivante (« Your next stop: Paris »).
- Le titre FOMO change selon l'état du site, dans cet ordre :
  1. release presque épuisée, avec le prix de la suivante ;
  2. soirée la plus vendue ;
  3. nombre de jours avant le départ ;
  4. sinon « Complete your {ville} week ».
- « Share the event » et « Coming with friends? » mènent vers le programme pour réserver à plusieurs.
- Dans l'admin, les propositions et le partage s'activent et se désactivent. Tous les textes se modifient dans Réglages › Textes.

## 10. Lien d'invitation : 4 soirées achetées par les amis = 1 soirée offerte

- Chaque acheteur a un lien personnel : la page de sa destination avec `?i=<code>` (code tiré de son e-mail, 8 caractères).
- Un visiteur qui arrive par ce lien garde le code 30 jours. Le code part avec son paiement.
- Quand les amis ont acheté le nombre de soirées réglé (4 par défaut, de 2 à 20), le parrain reçoit par e-mail un code « FREE-XXXXXX ».
  - Ce code offre une soirée (la plus chère du panier), une seule fois. Les pass ne sont jamais offerts.
  - Les frais de carte restent dus sur le reste.
  - Une commande passée avec son propre lien ne compte pas. Un remboursement ne reprend pas le cadeau.
- Sur la page de confirmation, un billet sombre « Bring 4, party free » montre l'avancée (ronds), le lien avec un bouton copier et « Send my link ».
- La page de confirmation n'a plus le texte « Save the QR codes… » ni le bouton « See upcoming events ».
- Admin :
  - Réglages › Invitations : interrupteur (coupé par défaut) et nombre de soirées pour 1 offerte.
  - Pages › checkout-success : le bloc d'invitation s'affiche ou se masque.
  - Réglages › E-mails : l'e-mail du cadeau se modifie.
- Aucune nouvelle table : tout est rangé dans `app_settings` (clés `site:invit…`). Si la lecture échoue, la page et le paiement continuent sans le bloc.

## 11. Landing par soirée (maquette LE1)

- Dans l'admin, chaque soirée a un interrupteur « Page ouverte (landing) ». Allumé, la soirée a sa propre page (`/events/<soirée>`), même si les autres soirées restent fermées.
- Haut de page en billet : photo 3:1, nom, accroche, 4 faits (date, portes, ville, âge), « From €… + fee », bouton « Get tickets » qui descend aux releases, ligne « Secure payment · Apple Pay · Google Pay · Tickets by email » sur une seule ligne.
- Releases empilées : la release ouverte porte la quantité (− / +) et le bouton « Checkout · total ». La dernière s'appelle « Last ». Pas de « Door price ». Le stock n'est jamais affiché.
- Checkout ouvre directement le paiement Stripe avec seulement ce qui a été choisi sur la page : la quantité de cette soirée et les soirées ajoutées dans « Make it a week ». Le panier n'est ni lu ni modifié.
- Sections activables dans l'admin (allumées par défaut) : Who is Makena (« Join 20,000+ people… », sans photos, chiffres de l'accueil), The vibe (photos de la destination qui défilent), Make it a week (autres soirées en vente de la même semaine, ajout en un clic), Coming with friends (partager, réserver ensemble).
- Know before you go : entrée, portes, lieu (lien carte si adresse), line-up, dress code, billets par e-mail.
- Bande du bas quand les releases quittent l'écran : release, total, − / +, Checkout.
- PC : billet en deux colonnes, releases à gauche, Know before you go et Coming with friends à droite, The vibe en deux bandes horizontales, Make it a week en 4 cartes.
- Thème sombre : couleur d'action du thème (cyan) sur la release ouverte, les ajouts et la bande du bas.
- The vibe passe avant les releases (Prices go up). Il montre la galerie de la destination, médiathèque comprise (même étiquette que la destination). Une photo qui a une vidéo courte dans la galerie joue la vidéo, muette, seulement à l'écran, jamais en mouvement réduit.
- Textes modifiables dans Réglages › Textes (groupe evenement, clés `ld_…`).

## 12. Find my tickets (/ticket sans code)

- `/ticket` sans code n'affiche plus « Missing ticket code. » mais un formulaire : e-mail et bouton « Email me my tickets ».
- La fonction `retrouver-billets` cherche les billets valides et à venir de cet e-mail (majuscules ignorées) et envoie un seul e-mail avec un lien vers chaque billet (`/ticket?ticket=CODE`, QR code).
- L'e-mail part seulement à cette adresse. La réponse est toujours la même, avec ou sans billets, et même si l'envoi échoue : la page ne dit jamais qui a acheté.
- 5 demandes au plus par adresse IP en 10 minutes, ensuite « Too many tries ».
- E-mail modifiable dans Réglages › E-mails (« Find my tickets »). Textes de la page dans Réglages › Textes (groupe commande, clés `rt_…`).
- Aucune nouvelle table.

## 13. Liste d'attente : alerte quand une place revient

- Nouvelle fonction planifiée `attente-alerte`, chaque heure (minute 41, `netlify.toml`).
- Elle regarde chaque soirée qui a des inscrits sur liste d'attente. Si la soirée a de nouveau une release en vente (remboursement, part de groupe non payée, stock augmenté dans l'admin), chaque inscrit pas encore prévenu reçoit un e-mail avec un bouton vers la soirée (programme de la destination, `#soiree-…`, sinon sa page).
- Un inscrit n'est prévenu qu'une fois : la date d'envoi est notée sur son inscription (`alerte`). Un envoi raté repart à l'heure suivante.
- Admin Ventes › Listes : « prévenu le … » à côté de l'inscrit, colonne `alerted` dans l'export CSV.
- E-mail modifiable dans Réglages › E-mails (« Liste d'attente : une place est revenue »).
- Aucune nouvelle table : les inscriptions restent dans `app_settings`.

## 14. Confirmation en billet + talon, carte I'm going (daf84b9)

- Chaque commande s'affiche comme un billet avec un talon détachable (maquette 4) : soirée, date, porteurs, QR caché derrière « Show QR codes ».
- La carte « I'm going » est une miniature. Un clic ouvre une fenêtre avec la story en grand (photo de la soirée en 3:1, infos, prénom en surbrillance, talon Makena avec logo et @makena_entertainment).
- Le client choisit d'afficher son prénom ou non (« Keisha is going » / « I'm going ») et une couleur parmi 5 (les 3 du logo, les 2 du fond du site). Un bouton passe à la photo suivante de la galerie.
- La carte s'enregistre en image (format story) ou se partage avec le partage du téléphone.
- La carte passe avant le lien d'invitation. Textes modifiables dans Réglages › Textes.

## 15. Codes de billet tirés d'un secret (6263a3b)

- Les nouveaux codes de billet ne se devinent plus : ils sont calculés avec un secret serveur (`TICKET_CODE_SECRET`, sinon la clé Stripe).
- Les anciens codes restent valables au scan et sur la page billet.

## 16. Double vérification (2FA) par compte admin

- Admin › Sécurité : chaque compte active ou coupe sa propre double vérification (appli d'authentification, code à 6 chiffres, QR à scanner).
- À la connexion, après le mot de passe, l'admin demande le code si le compte l'a activée.
- Le secret est chiffré et rangé dans `app_settings` (`site:2fa:<nom>`). Aucune nouvelle table.
- Admin › Comptes : le propriétaire peut réinitialiser la 2FA d'un autre compte (téléphone perdu).

## 17. E-mails veille / jour J / lendemain et avis sur le site

- Nouvelle fonction planifiée `rappels-soirees`, chaque jour à 10 h 17 UTC.
  - Veille : « See you tomorrow at … ». Jour J : « … is tonight » (avec rappel de la pièce d'identité). Lendemain : « How was … ? » avec 5 étoiles cliquables.
  - Un seul e-mail par adresse et par billet, jamais deux fois (trace dans `app_settings`). Un envoi raté repart le lendemain.
  - Chaque e-mail s'allume, se coupe et se modifie dans Réglages › E-mails.
- Avis : le lien du lendemain ouvre la page de la destination sur un petit formulaire (étoiles, prénom, texte). Le lien est chiffré : aucune adresse e-mail dans l'URL.
  - Un avis de 4 étoiles ou plus est publié tout de suite (seuil réglable). En dessous, il attend la modération.
  - La page destination affiche note moyenne et avis dès 3 avis publiés. L'interrupteur « Avis » de la page les masque.
  - Admin › Avis (propriétaire) : filtres En attente / Publiés / Masqués, boutons Publier et Masquer.
- Aucune nouvelle table : avis rangés dans `app_settings` (`site:avis:…`).

## 18. Améliorations AM1 à AM7

- **AM1 Invitations** : nombre de soirées offertes réglable de 1 à 5 (Réglages › Invitations). Le nombre est figé au moment où le cadeau est gagné.
- **AM2 2FA** : codes de secours à usage unique, pour se connecter avec un téléphone perdu, même quand on est le seul propriétaire.
- **AM3 Admin › Avis** : nom de la soirée affiché à la place de son identifiant.
- **AM4 Avis anti-spam** :
  - un avis qui contient un lien, ou un mot de la liste « Mots interdits » (Réglages › E-mails › lendemain), attend la modération même avec 5 étoiles ;
  - un avis se corrige pendant 7 jours après le premier envoi, ensuite il est figé (le site affiche « You already reviewed this night… »).
- **AM6 Devenir ambassadeur** :
  - lien « Become an ambassador » sur la confirmation et dans l'e-mail du cadeau, seulement une fois le premier palier atteint (première soirée offerte gagnée) ;
  - interrupteur dans Réglages › Invitations ;
  - Ventes › Codes : bloc « Liens d'invitation » (top 10 par soirées apportées).
- **AM7 Code FREE** (Réglages › Invitations) :
  - durée de validité en mois (0 = sans limite), date affichée dans l'e-mail ;
  - soirées où le code marche : toutes, la destination de l'ami, des destinations choisies ou des soirées choisies (cases à cocher, nom à gauche et date à droite) ;
  - conditions figées au moment où le cadeau est gagné.
- Aucune nouvelle table : tout reste dans `app_settings`.

## 19. The Programme : nom de l'event → sa landing (17/12)

- Automatique, sans réglage : dès que la page d'un event est ouverte en landing (Admin › Pages › l'event › interrupteur « Page ouverte »), son nom dans The Programme devient un lien vers cette page. Page fermée : le nom reste du texte, sans lien.
- L'ancien interrupteur sur la destination a été retiré (un ancien réglage enregistré est ignoré).
- Tests : `tests/programme-landing.test.mjs` (6).

## 20. Renommage propagé + partage des soirées (17/12)

- Soirée renommée dans sa propre page : le billet, l'e-mail, Stripe, le scan et Find my ticket prennent le même nom que le programme du site (avant, l'ancien nom de la ligne du programme restait).
- Release renommée dans Billets et prix : la page billet, l'e-mail, Find my ticket, la confirmation et la liste du scan montrent le nouveau nom.
- Scan réussi ou déjà fait : la réponse montre le nom actuel de la soirée.
- Aide dans l'éditeur de destination : si l'event a sa page soirée, c'est elle qui donne le nom.
- Partage d'une soirée (icône lien) : sa landing quand elle est ouverte, sinon sa place dans The Programme. Le code ambassadeur suit.

## 21. Renommage partout + adresse des soirées (17/12)

- Admin : Ventes (tableau de bord, commandes, résumé), remboursements, Billets et prix, Groupes et ventes des ambassadeurs montrent le nom actuel d'une soirée, d'un pass ou d'une release. Les commandes gardent l'ancien nom en base : c'est leur clé, rien ne casse.
- Billets et prix : lien « Changer le nom » qui ouvre la page de la destination (le nom d'une soirée ou d'un pass s'y change).
- Paiement groupé : page /groupe, paiement Stripe et e-mails prennent le nom actuel, même si la soirée est renommée après la création du groupe.
- Panier : une ligne ajoutée avant le renommage prend le nom actuel à l'ouverture du panier.
- Soirée renommée (page publiée) : nouvelle adresse tirée du nom (ex. `/events/dc-sunset-welcome`), l'ancienne redirige en 301. Adresse déjà prise : `-2`, `-3`… Revenir à l'ancien nom rend l'ancienne adresse.
- Fiche d'une page (Admin › Pages) : bouton « Changer l'adresse » ; l'ancienne adresse redirige vers la nouvelle.
- Tests : `adresse-renommage`, `admin-pages-adresse`, `noms-ventes`, `billets-noms-admin`, `groupes-noms`, `panier-complet-retire`, `admin-billets-cartes`.

## 22. Ventes : période gardée (17/12)

- Admin › Ventes : la période choisie (ex. « 7 derniers jours ») reste choisie à chaque ouverture, jusqu'au prochain changement. Gardée sur l'appareil, comme la devise.
- Nouvelles périodes : « 7 derniers jours » et « 30 derniers jours ».
- « Effacer les filtres » remet type, destination, soirée et recherche, pas la période.
- Tests : `admin-ventes-tableau` (période gardée), `ventes-calc` (7 et 30 jours).

## 23. Adresses des destinations : /portimao et /paris (17/12)

- Portimão passe de /afronation à /portimao ; Paris passe de /fete-de-la-musique à /paris. Même contenu.
- Les anciennes adresses (et leur .html) redirigent en 301 vers les nouvelles ; tous les liens internes suivent.
- Ensuite, l'adresse reste modifiable dans Admin → Pages → la page → « Changer l'adresse ».
- Test : tests/adresse-portimao.test.mjs.

## 24. Balise ChatGPT et /llms.txt (17/12)

- Balise `business-profile-verification` (vérification ChatGPT) : nouvelle valeur `BuaBKWuUTDFFqgwpEjYEjrciFgAwYoEppPl4tmQkqNI` sur toutes les pages et la 404.
- `/llms.txt` (format llmstxt.org) : résumé du site pour les assistants IA (Claude, ChatGPT…). Fonction `netlify/functions/llms.mjs`, générée depuis les pages publiées : titre de la page, description SEO saisie dans l'admin, sinon celle du modèle. Sections Destinations, Group trips, Guides, Join and contact, Optional. Mêmes exclusions que le plan du site. Purgé quand l'admin publie une page. Aucun réglage à faire.

## 25. Codes promo jusqu'à 100 % (17/12)

- Admin › Codes promo : pourcentage de 1 à 100 % (avant : 50 % au plus), choisi avec une barre glissante (valeur affichée en gros, flèches du clavier). Le montant fixe reste une case à remplir. Portée inchangée : tous les billets, des destinations ou des billets choisis, pass inclus ou non.
- Commande gratuite (tout le panier à 100 %) : elle passe quand même par Stripe, à 0 €, sans carte demandée et sans frais de carte. Le paiement en plusieurs fois n'est pas proposé.
- Webhook et page de confirmation : une commande « no_payment_required » crée et envoie les billets comme une commande payée. Un séjour n'est jamais marqué payé sans paiement.

## 26. Pixel Meta, bandeau cookies et API Conversions (17/12)

- Admin › Pages › Commun › Pixel Meta : interrupteur, numéro du pixel (1231363645790523 par défaut), code de vérification du domaine (balise `facebook-domain-verification`), code de test, textes du bandeau (texte, Accept, Decline, lien).
- Bandeau cookies en bas de page au premier passage. Le pixel ne se charge qu'après Accept. Decline : rien n'est envoyé, les cookies `_fbp` / `_fbc` sont effacés. Choix gardé 6 mois ; un lien `#mk-cookies` (page /cookies) rouvre le bandeau.
- Événements envoyés au pixel depuis la mesure existante : PageView, ViewContent (pages destination, soirée, voyage), AddToCart, InitiateCheckout, Purchase (eventID = numéro de commande Stripe), CompleteRegistration (inscription), Lead (contact, ambassadeur, voyage). Valeurs réelles du panier, jamais de stock.
- API Conversions : à l'achat payé (webhook Stripe), le serveur envoie aussi Purchase à Meta, avec le même identifiant que le pixel (Meta ne le compte qu'une fois). Seulement si le visiteur a cliqué sur Accept. E-mail haché SHA-256, IP, navigateur, cookies du pixel. Une panne de Meta ne bloque ni billets ni e-mails.
- Jeton de l'API Conversions : Admin › Réglages › Meta. Il est collé une fois, gardé côté serveur (`site:secret:meta-capi`) et jamais réaffiché ; on peut le remplacer ou le supprimer. Sans jeton dans l'Admin, la variable Netlify `META_CAPI_TOKEN` est utilisée si elle existe.
- Toutes les ventes passent par le serveur (iPhone compris, même quand le navigateur bloque le pixel) : panier de billets, commandes gratuites, 1er paiement en plusieurs fois, part payée d'un groupe (/groupe), réservation de voyage (acompte ou totalité, forfaits ski compris, un seul Purchase). Montant envoyé = le paiement fait ce jour-là (acompte, 1re échéance), jamais le total. Ne sont jamais envoyés : le solde d'un voyage et les échéances suivantes d'un paiement en plusieurs fois.
- Meilleure reconnaissance des acheteurs par Meta : en plus de l'e-mail, le serveur envoie haché (SHA-256) le téléphone, prénom, nom, ville, code postal, pays et un identifiant client, quand Stripe les a.
- CSP : `connect.facebook.net` autorisé pour les scripts. Pages /cookies et /privacy réécrites (pixel avec accord, données envoyées à Meta).

## 27. Code promo dans le panier (17/12)

- Panier : champ code et bouton Apply sur une ligne, ligne de remise, total mis à jour, bouton pour retirer le code.
- Le serveur vérifie le code (code admin, code FREE, code ambassadeur). La remise ambassadeur s'applique aussi aux pass.

## 28. Boutons qui chargent et apparitions animées (17/12)

- Boutons d'action (Book now, Checkout, Apply, envoi des formulaires…) : appui « ressort » et petit billet qui tourne dans le bouton pendant l'attente. Pas de vert au succès.
- Ce qui apparaissait d'un coup entre maintenant en douceur : proposition de pass dans la barre (après 3 s), compte à rebours, onglets des jours, messages du code promo, propositions du panier, étapes du séjour, messages de succès des formulaires, bandeau cookies.
- Mouvement réduit (réglage du téléphone) : tout apparaît tout de suite, sans animation.
- Tests : `bouton-charge` (3), `offre-delai` (apparition animée + immédiate en mouvement réduit), suites panier, séjour, accueil.
- Vérifié à l'écran le 17/12 sur /portimao et /afriskii-snow-escape, 375 et 1280, clair et sombre, mouvement réduit : la proposition de pass part de l'opacité 0 avec 1 animation, et s'affiche tout de suite en mouvement réduit ; aucune erreur JS, pas de débordement.

## 29. Admin : interrupteurs on/off (17/12)

- Partout dans l'Admin où l'on active ou désactive une option, la case à cocher devient un interrupteur on/off (champs oui/non des pages, codes promo actif/pass, paiement en plusieurs fois, colonnes des Ventes).
- Les listes à choix multiples (soirées, destinations, billets) gardent des cases à cocher.
- Test : `tests/admin-interrupteurs.test.mjs` (3).


## 30. Bouton Apply du panier : sans à-coup (17/12)

- Pendant la vérification du code, le bouton garde sa place et sa largeur : il ne pousse plus le champ, ne dépasse plus à droite et ne s'élargit plus pour « Checking… ». À la fin, il reprend sa taille en douceur.
- Même correction pour tous les boutons qui chargent (avis, liste, formulaires, séjour, voyage, groupe) : le texte d'attente est posé par l'animation.

## 31. Landing d'une soirée : retour à la maquette LE1 + textes (17/12)

- Titres de section simples (« Prices go up », « The vibe », « Know before you go », « Make it a week ») : plus de grand titre affiche ni de rond orange sur la landing.
- Billet : description courte sous le nom ; encoches du billet sans débord ; ligne de confiance avec icônes sur 2 lignes (cadenas, Apple Pay · Google Pay, enveloppe).
- Nouveau bloc juste sous le billet : la description longue de la soirée (titre = « Titre du texte »), en paragraphes. Know before you go n'a plus de paragraphe, seulement les lignes.
- The Programme garde la description courte ; la landing montre la longue.
- Admin › page d'une soirée : les champs s'appellent « Description courte » (The Programme, billet) et « Description longue » (landing, une ligne vide = nouveau paragraphe).
- Textes longs écrits pour les 13 soirées de Portimão 2027, sans rien inventer (dates, heures, styles, tenue, releases qui montent).
- Tests : `landing-soiree` (17).

## 32. Soirée renommée : l'adresse suit toujours le nom (17/12)

- Une soirée renommée avant la règle « nouveau nom = nouvelle adresse » gardait l'ancienne adresse. Maintenant l'adresse prend le nom dès que l'Admin ouvre la liste des pages (ou à la publication suivante). L'ancienne adresse redirige (301).
- Vaut pour toutes les soirées, anciennes comprises. Une adresse choisie à la main n'est jamais remplacée.
- Toutes les anciennes adresses restent en mémoire (même après plusieurs changements de nom) et mènent à la dernière, comme /afronation → /portimao.
- Tests : `adresse-renommage` (9).

## 33. Plus de nom « Afro Nation » dans les contenus + textes longs plus longs (17/12)

- Le nom « Afro Nation / Afronation » est retiré de tout le texte visible : pages du dépôt (titres, FAQ, SEO, photos, accroches), noms et descriptions des billets (Stripe), 404, étiquette par défaut des destinations. Il devient « festival week » ou « Portimão » selon la phrase.
- Les adresses restent (ex. /afronation, /afronation-after-parties-portimao) : ce sont d'anciens liens qui redirigent ou des pages déjà indexées.
- Les 13 descriptions longues de Portimão 2027 passent à 5 paragraphes, toujours sans fait inventé.
- Tests : `sans-afronation` (3), `landing-soiree` mis à jour.

## 34. QR codes des pass : VIP en or, Elite en orange, 3X en cyan (17/12)

- VIP Infinite : un seul QR code doré, valable pour toutes ses soirées. Au scan, il compte une entrée par soirée : la même soirée le refuse une 2e fois (« déjà entré »), une soirée hors du pass le refuse (« mauvaise soirée »).
- Elite : un QR orange par soirée choisie. 3X Access : un QR cyan par soirée choisie. Billets à l'unité : QR noir, comme avant.
- Codes : `MKN-<10 caractères>-V01…` (VIP, une ligne par soirée en base), code montré `MKN-<…>-V` ; Elite `…-E01`, 3X `…-X01`. Aucune table changée : le scan trouve la ligne de la soirée choisie.
- Commandes déjà enregistrées et rejouées par Stripe : les anciens codes sont gardés, pas de doublon.
- Partout le même style (maquette B) : page de confirmation, e-mail du billet, Find my tickets, page /ticket. Carte VIP : « N parties · 1 QR code », « scanned once at each party » et la liste des soirées.
- Confirmation d'un VIP : plus aucune autre soirée proposée (il a déjà tout) ; le reste de la page reste (amis, talon).
- Textes de la carte modifiables dans Admin › Textes du site › commande (pass_elite, pass_trois, vip_soirees, vip_scan).
- Tests : `qr-pass` (11), `confirmation-cf` (VIP sans propositions).

## 35. Soirée ajoutée au pass VIP : ouverte aussi aux VIP déjà vendus (17/12)

- Une ou plusieurs soirées ajoutées au VIP après des ventes : chaque VIP déjà vendu et toujours valable y a accès, avec le même QR doré. Rien à renvoyer.
- Au scan, c'est immédiat. Chaque heure (fonction planifiée `vip-soirees`, minute 53), tous les VIP sont complétés : la nouvelle soirée apparaît dans leur billet, leur e-mail renvoyé et Find my tickets, et compte dans le stock de la soirée.
- Un VIP remboursé ou annulé ne reçoit rien. Une soirée hors du pass reste refusée au scan.
- Aucune table changée : une ligne de plus par soirée, numéro suivant (…-V14).
- Tests : `qr-pass` (15).

## 36. Landings : achat, titres affiche (17/12)

- Une soirée encore « en annonce » se vend sur sa landing dès que sa destination est en vente (et que la date d'ouverture des ventes est passée), comme dans The Programme.
- Titres de section de la landing au style « affiche » de la page destination (autocollant, dernier mot en couleur), à la demande du propriétaire. Remplace la règle « titres simples » du § 31.
- Dépôt inchangé : les soirées restent fermées par défaut. Les landings s'ouvrent en base (« Page ouverte » dans Admin ou requête SQL fournie à part) ; le propriétaire garde Welcome Party et All White Night ouvertes.
- The vibe : un seul endroit. La galerie de la page destination (et la médiathèque avec son étiquette) remplit The vibe de la destination et de toutes ses landings ; nombre de photos et vidéos libre (bloc masqué sous 2).
- Médias réservés aux landings : champ « Landings : photos et vidéos en plus dans The vibe » de la page destination (Admin). Toutes les landings de la destination les montrent, avant la galerie et sans doublon ; la page destination ne les montre pas.
- Accueil « Coming up » : une carte en vente (« On sale ») dont le bouton dit encore « Get notified » affiche « Get tickets → » tout seul (texte réglable : Textes du site › Page d'accueil). Un texte de vente choisi (« See the events → ») reste. Repasse en annonce : « Get notified » revient.
- Aperçu (deploy-preview, branch-deploy) : les liens des e-mails et des paiements (paiement groupé, paiement en plusieurs fois, retour Stripe) prennent l'adresse de l'aperçu (`DEPLOY_PRIME_URL`). Avant, ils allaient sur makenaevents.com, encore l'ancien site : le lien du paiement groupé tombait en 404. En production, rien ne change.
- Tests : `landing-soiree` (21), `accueil-bouton-vente` (3), `url-site` (5).

## 37. Paiement groupé : retirer un ami, annuler le groupe, page refaite (17/12)

- Page /groupe refaite (maquette A choisie) : étiquette de la soirée, carte « 1 of 3 paid » avec compte à rebours des places tenues et barre colorée, carte « Your share » avec Pay my share, liste des personnes avec pastilles de statut colorées (Paid vert, Waiting ambre, Back on sale gris), thème sombre, squelette pendant le chargement.
- Organisateur seulement : « Remove » sur un ami qui n'a pas payé (sa place repart en vente tout de suite, l'ami reçoit un e-mail) et « Cancel the group » en rouge (toutes les places non payées repartent en vente, les billets payés restent valables, aucun remboursement automatique, les amis non payés reçoivent un e-mail). Chaque action demande une confirmation, bouton rouge.
- Un ami ne peut ni retirer ni annuler (refus 403 côté serveur). Un ami déjà payé ne peut pas être retiré (409).
- Admin › Ventes › Groupes : bouton rouge « Annuler le groupe » (même effet), avec confirmation ; un groupe annulé est marqué « Annulé ».
- Textes de la page dans Réglages › Textes › Paiement groupé ; e-mails « Groupe : ami retiré » et « Groupe : annulé » modifiables dans Admin.
- Aucune table changée : le groupe garde `annule` et `retire` dans sa ligne app_settings ; une place remise en vente = réservation expirée maintenant.
- Organisateur : « + Add a friend » (nom + e-mail, place tenue jusqu'à la même échéance, lien envoyé par e-mail, refus si la soirée est complète, si le groupe est clos ou plein à 10) et « + Add another party » (autres soirées de la même destination : un nouveau groupe se crée avec les mêmes personnes, chacune reçoit son lien).
- Panier : une ligne de 2 billets ou plus montre une carte cyan « Coming with friends? » (avatars, « Each pays {prix} with their own link. We hold the {n} spots for 48 h. », bouton « Split it {n} ways → »), maquette 1 choisie. Textes dans Réglages › Textes › Panier.
- Squelettes de chargement : tous les écrans de l'admin (listes, tuiles + liste pour Ventes et Scan, grille pour Médias) et la page de confirmation de commande montrent des blocs à la forme du contenu au lieu de « Chargement… ». Pulsation seulement si le mouvement est permis.
- Tests : `groupe-annuler` (6), `admin-groupes` (3), `groupe-page` (13), `groupe-ajouter` (3), `groupe-panier` (2), `squelettes` (3).
- Même équipe : un groupe ouvert pour une autre soirée est relié aux autres (champ `equipe`). En haut de /groupe, un onglet par soirée avec « x of y paid » ; chacun voit son propre lien (même e-mail), jamais celui d'un autre. Texte « This crew’s parties » modifiable (Réglages › Textes › groupe).

## 38. Invitations : e-mail de progrès à chaque réservation d'un ami (18/12)

- Quand un ami réserve avec le lien d'invitation, le propriétaire du lien reçoit un e-mail « 2 of 4: 2 more for a free night » : des points (verts = soirées faites), son lien à repartager et un bouton.
- Pas envoyé quand la réservation fait gagner le code : l'e-mail du code part à la place. Après un code, le compte repart (5 soirées → « 1 of 4 »).
- Jamais en double : un webhook rejoué ou une page de succès rechargée retrouvent la vente déjà notée. Un e-mail refusé est écrit au journal ; la vente reste comptée et le paiement n'est jamais bloqué.
- Admin : interrupteur « E-mail de progrès à chaque réservation d'un ami » dans Réglages › Invitations (allumé par défaut) ; textes dans Réglages › E-mails › « Lien d'invitation : un ami a réservé (progrès) ».
- Tests : `invitations` (4 nouveaux).

## 39. Afro Nation dans le référencement, sans jamais laisser croire à un lien officiel (19/12)

- Titre et description Google avec « Afro Nation » : page Portimão et guides (after parties, best after party, FAQ, pool parties, boat parties). Tout reste modifiable dans Admin (champs Titre Google / Description Google).
- Soirées (2026 et 2027) : noms affichés sur le site inchangés. Titre Google (résultats Google et onglet du navigateur) = nom + « Afro Nation Festival Week », ex. « Welcome Party · Afro Nation Festival Week Portimão 2027 » (60 caractères max ; noms longs : « … · Afro Nation Week »). Les deux kick-offs gardent leur nom seul, pour ne jamais suggérer un lancement officiel. Pour les 12 soirées 2027, « Afro Nation » va seulement dans la description Google (ex. « Welcome Party: a Makena night party in Portimão during Afro Nation week. June 5, 2027, 10 PM to 4 AM. 18+. ») et dans le texte.
- Une phrase visible par page : accroche de Portimão, intro des guides (« during Afro Nation week 2027 »), deuxième paragraphe de chaque soirée (« … is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13. »).
- Formulations neutres seulement : « Afro Nation after parties », « during Afro Nation week ». Jamais official, partner, affiliated, sponsor, presents à côté du nom. Les dates d'Afro Nation ne sont pas écrites ; seules celles de Makena (June 5 to 13).
- Page Portimão, Quick answers : « …during Afro Nation week ».
- Une seule phrase d'indépendance, dans la FAQ Portimão : « Is this the official Afro Nation after party? » → « No. Makena is an independent organiser, not affiliated with Afro Nation… ».
- Welcome Party 2026 et 2027 : le mot « official » est retiré de l'accroche et du texte (« The Makena welcome night opens Portimão 2027. »), pour qu'avec Afro Nation dans le titre Google personne ne croie à la soirée officielle du festival.
- Le kick-off s'appelle « Official Festival Kick-Off » : il ne porte pas le nom Afro Nation, pour ne jamais suggérer un lancement officiel du festival.
- JSON-LD des soirées : la description Google remplace l'accroche quand elle est remplie.
- Pages déjà publiées dans Admin : lancer `docs/supabase/afro-nation-seo.sql` une fois (titres et descriptions des guides, descriptions des soirées ; titres des soirées remplacés seulement s'ils n'ont pas été modifiés dans Admin ; textes visibles remplacés seulement s'ils n'ont pas été modifiés dans Admin ; question FAQ ajoutée une fois). Testé deux fois de suite sur un Postgres local.
- Tests : `sans-afronation` réécrit (aucune phrase avec Afro Nation + official/partner/affiliat/sponsor/presents/collab sauf la réponse FAQ ; question unique ; titres et descriptions des guides ; noms des soirées sans Afro Nation, titre Google avec (sauf kick-off), description et texte des soirées 2027 avec ; kick-off sans le nom), `seo-details` (1 nouveau).

## 40. Admin : thème noir par défaut et thème clair (19/12)

- Admin seulement ; le site public ne change pas.
- Thème sombre : fond noir pur, surfaces gris neutres (plus de teinte chaude), accent cyan. Toutes les couleurs écrites en dur passent par des variables.
- Thème clair : fond sable très clair, cartes et barre latérale blanches, texte sombre, accent bleu canard lisible.
- Bascule lune / soleil à côté de FR/EN : barre latérale, feuille « Plus » sur téléphone, écran de connexion. Choix gardé sur l'appareil (`mk-admin-theme`), appliqué avant l'affichage (`assets/admin/theme.js`), donc sans flash.
- La page partenaire Afriskii charge aussi `admin.css` : elle passe aussi au noir.
- Test : `admin-theme` (fond noir, bascule clair, choix gardé après rechargement, téléphone sans débordement).

## 41. Admin : onglets du bas refaits, animations et transitions partout (19/12)

- Téléphone : la barre d'onglets devient une barre flottante arrondie. Version « bulle pleine » choisie : un rond orange plein dépasse de la barre et glisse d'un onglet à l'autre, l'icône active monte dedans et se redessine quand on arrive dessus ; chaque icône s'enfonce légèrement au toucher. « Plus » a une vraie icône (grille).
- Ordinateur : la même bulle glisse en hauteur dans le tiroir, avec son trait orange.
- Feuille « Plus » : poignée, voile qui fond, liens en cascade, fermeture animée ; langue et thème sur une ligne, Sécurité et Se déconnecter dessous.
- Chaque écran arrive en fondu, bloc après bloc. Message d'état qui monte du bas. Sélecteurs FR/EN et thème avec bulle qui glisse. Changement de thème en fondu. Boutons et champs avec transitions douces.
- « Animations réduites » du téléphone ou de l'ordinateur : tout est immédiat.
- Test : `admin-animations` (3).

## 42. Page Links (/links) et son éditeur en lignes dans l'Admin (22/12)

- Nouvelle page `/links`, comme un Linktree : diaporama de photos en haut (sans compte à rebours), nom et bio, puis une carte par destination ou voyage. Une carte se retourne pour montrer les prochaines soirées avec TICKETS ; une seule carte ouverte à la fois ; elle se referme en touchant le vide, avec ↺ ou avec Échap. Animations réduites : simple fondu.
- Les lignes s'ajoutent toutes seules depuis les pages destination et voyage. Une destination passée disparaît. Une ligne sans soirée à venir (voyage) est un lien direct.
- Au dos d'une carte : les soirées marquées ★ ; sans ★, les 3 prochaines.
- SEO neutre : titre « Makena Links · Afro Nation Week Portimão after parties ». Jamais de mot laissant croire à un lien officiel.
- Admin › Pages › Links : une ligne par destination, tout sur la même ligne, téléphone compris. Poignée pour glisser (et ↑↓ sur ordinateur) : l'ordre choisi est celui de /links (ex. Paris tout en haut). Interrupteur Visible, ★ pour choisir les soirées, ✎ renommer sur place (Entrée enregistre, Échap annule), ✓ Valider, 🗑 Supprimer en rouge avec « Supprimer X ? ». Ajouter une annonce (ex. Berlin), liens externes et réseaux de la même façon. Adresse `javascript:` refusée : https:// ou /page seulement.
- Sur téléphone, l'état (validé, à valider, passé, page absente) est un point de couleur.
- Tests : `site-liens`, `liens-auto`, `admin-liens-auto`, `admin-liens-lignes`.

## 43. Passe « mobile natif » sur tout le site et l'Admin (22/12)

- Audit au téléphone (375 px, tactile) des 64 pages publiques et de 14 écrans de l'Admin : aucun champ sous 16 px (pas de zoom iPhone), aucun débordement de page.
- Déjà en place, vérifié : flash bleu au toucher coupé, `touch-action: manipulation`, texte des boutons non sélectionnable, zones de l'encoche (`viewport-fit=cover`), couleur de la barre d'état claire et sombre, hauteurs en `dvh`.
- Ajouté : `interactive-widget=resizes-content` sur toutes les pages (Android : le clavier réduit la page, la barre de paiement reste au-dessus).
- Prénom et nom : majuscule automatique en début de mot (inscription, voyage, réservation, groupe). Pseudo Instagram : sans correction automatique.
- Dernier survol non protégé (`.vo-igc:hover` en animations réduites) mis sous `(hover: hover)` : plus d'effet collé après un toucher.
- Admin : panneaux collants en `dvh`.
- Test : `mobile-natif` (balise viewport, champs, aucun `:hover` hors `(hover: hover)`).
- À confirmer sur un vrai téléphone : clavier Android, zoom des champs iPhone, toucher sans effet collé.

## 44. Afriskii : page partenaire retirée, ventes dans l'Admin (23/12)

- La page publique `/afriskii-partner` (accès par code) est supprimée. `/afriskii-partner` et `/afriskii-partner.html` redirigent vers `/admin/` (301).
- Les mêmes données (commandes de billets, encaissé, réservations Snow Escape, export CSV) sont dans Admin › Ventes › onglet Voyages, bloc « Partenaire Afriskii », avec la session admin (rôle gestion).
- La fonction `admin-afriskii-orders` ne change pas. Le code partenaire (`AFRISKII_PARTNER_TOKEN`) n'est plus utilisé par le site ; la variable peut être retirée de Netlify.
- Tests : `admin-afriskii` (données, session admin sans code partenaire, texte sûr, CSV, 375 px, redirection), `partenaire` retiré.
