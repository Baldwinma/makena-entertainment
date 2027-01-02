# À faire de ton côté

Liste des tâches qui ne peuvent pas se faire dans le code. Cocher quand c'est fait.
Mise à jour : 17 décembre 2026.

## PostHog (mesure des visiteurs jusqu'à l'achat)

Le code est prêt sur DEV/vente-billets. Il ne mesure rien tant que la clé n'est pas dans Netlify.

- [ ] Créer un compte sur posthog.com, en choisissant la région **EU**.
- [ ] Dans Project settings, activer le mode sans cookies (« cookieless server hash mode »). Sans lui, les événements risquent d'être refusés.
- [ ] Dans Netlify (Site configuration → Environment variables), ajouter `POSTHOG_KEY` avec la clé du projet (commence par `phc_`, elle est publique). Portée : Functions.
- [ ] Dans PostHog, créer le tunnel : `$pageview` → `add_to_cart` → `checkout_start` → `purchase`.
- [x] Page Privacy : PostHog, Supabase et Resend ajoutés (17/12).
- [ ] Plausible : décider après avoir testé PostHog.

## Apple Pay et Google Pay (Stripe, mode réel)

Aucun code à changer.

- [ ] Stripe → Settings → Payments → Payment methods : activer Apple Pay et Google Pay.
- [ ] Stripe → Settings → Payment method domains : ajouter `makenaevents.com` et `www.makenaevents.com` (et `makenawebsite.netlify.app` si des clients y paient).
- [ ] Si Stripe demande un fichier de vérification : me l'envoyer, je le mets en ligne.
- [ ] Tester : Apple Pay dans Safari avec une carte dans Wallet ; Google Pay dans Chrome avec une carte enregistrée.

## Nouveau (16/12)

- Get notified avec l'e-mail seul (Paris) et liste d'attente quand une soirée est complète : les e-mails sont dans Ventes → Listes (copier, exporter en CSV). Ils ne sont pas encore envoyés automatiquement à l'ouverture des ventes : il faut les copier dans un e-mail groupé.
- Relance des paniers abandonnés : e-mail 31 min après un paiement commencé et pas fini, une seule fois, avec un lien qui rouvre le panier.
- Paiement groupé : dans le panier, une ligne de 2 billets ou plus propose « Split with friends ». L'organisateur donne le prénom et l'e-mail de chaque ami (10 personnes au plus) ; une place est bloquée par personne pendant 48 h au prix du moment et chacun reçoit son lien pour payer sa part. Rappel 24 h avant la fin. Au délai, les parts payées gardent leur billet, les autres places sont remises en vente, rien n'est remboursé. L'organisateur peut payer à la place d'un ami. Suivi dans Ventes → Listes, bloc Groupes.
  - [ ] Les 4 e-mails (organisateur, invité, rappel, fin) se modifient dans Réglages → E-mails.
  - La fonction planifiée `groupes-echeances` tourne toutes les heures : rien à faire, elle part avec la mise en ligne.
  - Le webhook Stripe doit envoyer `checkout.session.completed` (déjà le cas pour les billets) : c'est lui qui marque une part payée.

## Audit BeaverCheck du 16/12 : ce qui se fait chez toi (pas dans le code)

- [ ] URGENT : renouveler le nom de domaine makenaevents.com (il expire dans environ 33 jours, vers la mi-janvier 2027). Activer le renouvellement automatique chez le registraire.
- [ ] Activer le verrou du domaine (« registrar lock » / « transfer lock ») chez le registraire.
- [ ] DMARC : passer l'enregistrement DNS `_dmarc` de `p=none` à `p=quarantine` et ajouter `rua=mailto:` vers une adresse qui reçoit les rapports. Vérifier d'abord que Resend (SPF/DKIM) est bien en place.
- [ ] Facultatif : DNSSEC et un enregistrement CAA (autoriser seulement Let's Encrypt, utilisé par Netlify).
- [ ] Facultatif : HSTS « preload » (hstspreload.org) une fois sûr que tous les sous-domaines sont en HTTPS.
- [ ] Pages légales écrites le 17/12 : /accessibility et /cookies (liens dans le pied de page). À relire, modifiables dans Admin › Pages.

## Décisions à prendre

- [x] Paiement en dollars de Baldwin : tous les fuseaux « America/ » (Canada, Brésil, Mexique…) paient en USD. Gardé tel quel pour le moment (décidé le 17/12).
- [ ] Mise en ligne : donner ton accord pour le squash de DEV dans migrate, puis dans main (rien n'y va sans accord). Partir de main pour garder les vrais prix.
- [ ] Capacité de chaque soirée et de chaque release : la confirmer dans l'admin (Billets et prix). Le pass est refusé quand une soirée choisie est complète.
- [ ] Nom du pass VIP : le propriétaire s'en charge dans l'admin (Billets et prix).
- [x] Frais de service : affichés à part (décidé le 16/12). Les pass montrent aussi le prix par soirée, sans frais.
- [ ] Pixel Meta : pas pour le moment (décidé le 17/12).
- [x] Paiement groupé : un lien par ami, l'argent encaissé reste encaissé (décidé le 16/12, codé).
- [x] Pages de soirée : landing par soirée faite (Admin › Pages › la soirée › « Page ouverte »), anciennes adresses redirigées vers le programme.
- [ ] (En pause, décidé le 17/12) Demander à Baldwin les journaux Netlify et Stripe des derniers achats : repérer un client qui a payé sans recevoir son billet ou son e-mail avant les corrections, et lui renvoyer.

## Contenus à corriger dans l'admin

- [ ] FAQ de Portimão : relire les réponses (dates, âges : 18+, sauf Afriskii 21+).
- [ ] Descriptions des soirées : relire celles qui sont vides ou trop courtes.
- [ ] Le 6 juin s'appelle « RNB Day Party » sur le site, mais son billet s'appelle « Brunch & Day Party » dans le catalogue : choisir un seul nom.
- [ ] FAQ de Portimão dans l'admin (contenu enregistré en ligne) : pour la liste automatique des soirées, cocher « Soirées tirées du programme » (nuit / jour) dans les sections, et écrire {nombre}, {nuits}, {jours} ou {soirees} dans les textes à la place des chiffres. Sans ça, l'ancien texte enregistré reste affiché.
- [ ] Paris : vérifier dans l'admin que « Get notified : e-mail seul » est coché (page Fête de la Musique). Les inscrits arrivent dans Ventes → Listes.
- [ ] Relances de panier : elles ne partent pas pour l'instant. Stripe a refusé la case d'accord e-mails au paiement (retirée pour que les paiements passent) ; il faut décider d'une case d'accord à nous, dans le panier. Texte modifiable dans Réglages › E-mails › Panier abandonné.
- [ ] « Five Elite » : vérifier le texte du pass Elite (5 soirées au choix).

## Limite connue

- Un paiement de pass commencé mais pas payé ne bloque pas les places des soirées choisies. Si deux personnes ouvrent le paiement en même temps pour la dernière place, les deux peuvent payer : il faut alors en rembourser une (Ventes → Commandes).

## Lien d'invitation (soirée offerte)

- Allumer la fonction dans Admin › Réglages › Invitations (coupée par défaut), et choisir le nombre de soirées (4 par défaut).
- Si la page « checkout-success » a déjà été enregistrée dans l'admin, vider ses champs « Aide » et « Bouton » : le texte « Save the QR codes » et le bouton « See upcoming events » disparaissent alors aussi en ligne.

## Landing par soirée

- Pour ouvrir la page d'une soirée : Admin › Pages › la soirée › « Page ouverte (landing) ». Dès qu'elle est ouverte, le nom de la soirée dans The Programme devient un lien vers elle (rien d'autre à régler). Les sections Who is Makena, The vibe, Make it a week et Coming with friends se coupent une par une.
- Textes : « Description courte » = The Programme et sous le nom sur la landing ; « Description longue » = le texte qui convainc sur la landing. Les 13 soirées de Portimão 2027 ont un texte long dans le code. [ ] Si une soirée a déjà été enregistrée dans l'Admin, c'est la version de l'Admin qui s'affiche : y coller le nouveau texte long (soirée renommée en Old School Music Party : à relire, le texte parle des hits des années 2000).
- Soirée renommée : l'adresse suit le nom toute seule (à l'ouverture d'Admin › Pages). L'ancienne adresse redirige.
- [ ] Nom « Afro Nation » interdit dans les contenus : retiré du code. Les versions déjà enregistrées dans l'Admin le gardent (ex. Welcome Party : « Makena opens Afronation week 2027… ») : à corriger dans l'Admin.
- Seules les soirées avec « Page ouverte (landing) » ont une landing (aujourd'hui : Welcome Party et Sunday Funday / Old School Music Party). Les autres adresses renvoient vers /portimao.
- The vibe reprend les photos de la galerie de la destination (et celles de la médiathèque avec l'étiquette de la destination) : en ajouter au moins 2 pour que le bloc s'affiche. Pour une vidéo : Admin › Pages › la destination › galerie › « Vidéo courte et muette » à côté de la photo, ou une vidéo dans la médiathèque avec l'étiquette.

## Nouveau (17/12)

- [ ] Netlify → Environment variables : ajouter `TICKET_CODE_SECRET` (une longue phrase au hasard, portée Functions). Sans elle, les codes de billet utilisent la clé Stripe ; changer la clé Stripe changerait alors les nouveaux codes.
- [ ] Admin › Sécurité : activer la double vérification (2FA) sur ton compte, puis noter les codes de secours sur papier (un code ne sert qu'une fois).
- [ ] Admin › Réglages › Invitations : choisir le nombre de soirées offertes (1 à 5), la durée de validité du code FREE (0 = sans limite) et les soirées où il marche (toutes, la destination de l'ami, des destinations ou des soirées choisies). « Become an ambassador » n'apparaît qu'après la première soirée offerte gagnée ; l'interrupteur est dans la même page.
- [ ] Admin › Réglages › E-mails › lendemain : remplir « Mots interdits » (séparés par des virgules). Un avis avec un de ces mots, ou avec un lien, attend ton accord dans Admin › Avis.
- [ ] Admin › Avis : passer de temps en temps pour publier ou masquer les avis en attente.
