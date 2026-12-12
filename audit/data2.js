/* ---------- data: journeys, ticketing, features, roadmap ---------- */
const JOURNEYS=[
['Découverte sur Instagram','Voit un Reel, clique le lien de bio','Page événement avec la même affiche et le même prix','Chargement lent, prix différent','Landing dédiée < 2 s, prix total identique','Taux de clic vers billets'],
['Achat d\'un billet','Choisit un palier, paie','Feuille de billets, Apple Pay, e-mail seul','Compte exigé, frais surprise','Barre collée, total frais compris, pas de compte','Conversion page → paiement'],
['Achat à plusieurs','Veut que les amis paient chacun leur part','My Crew : lien de groupe, paiement séparé, billet par personne','Un seul payeur avance tout','Chacun paie sa part, délai de blocage clair','Part des billets achetés en groupe'],
['Réservation d\'un voyage','Compare, choisit, verse un acompte','Total, inclus, échéancier visibles avant le formulaire','Page longue, formulaire en premier','Acompte en ligne, solde automatique','Acomptes par visite de fiche'],
['Après l\'achat','Attend l\'événement','Billet dans le portefeuille, guide, rappels','Un e-mail puis le silence','Compte à rebours, plan, météo','Ouverture du billet avant le jour J'],
['Jour J','Cherche l\'entrée, le quai, l\'heure','Mode Live : billet hors ligne, itinéraire, horaires','Réseau saturé, PDF introuvable','Billet en cache, Apple/Google Wallet','Temps d\'entrée, tickets perdus'],
['Après l\'événement','Veut retrouver les photos','Souvenirs, avis, prochaine date','Aucune relance','Mémoires et rappel ciblé après 48 h','Rachat sous 90 jours'],
['Perte du billet','Ne retrouve plus son e-mail','« Find my ticket » par e-mail, renvoi immédiat','Support manuel','Lien magique, renvoi automatique','Demandes support'],
['Transfert à un ami','Ne peut plus venir','Transfert nominatif, QR régénéré','Aucun transfert','Transfert gratuit avant la date limite','Transferts réussis'],
['Changement de date','L\'organisateur déplace l\'événement','Message, choix : garder, rembourser, échanger','Communication tardive','Trois options explicites, délai affiché','Remboursements, plaintes'],
['Remboursement','Demande une annulation','Politique visible avant achat, suivi','Réponse lente','Statut en ligne, délai promis','Délai moyen de traitement'],
['Contact support','A une question avant d\'acheter','Aide contextuelle, WhatsApp, FAQ','Formulaire seul','Réponse sous 4 h ouvrées','Questions résolues en un échange'],
['Retour au site','Revient pour un autre événement','Recommandation par ambiance, Passport','Aucun souvenir de lui','Compte facultatif, e-mail reconnu','Taux de retour à 90 jours']];
const TOPT=[
['Garder Stripe seul','Embedded Checkout déjà branché, webhook signé, e-mails par Resend','Aucun portefeuille, pas de liste d\'attente, pas de transfert',[3,3,2,2,5],'Bon départ, insuffisant à 12 mois'],
['Stripe + ajouts maison','Wallets Apple/Google, liste d\'attente, transfert nominatif, échéancier','Développement et support à porter',[5,4,4,5,4],'Retenue : contrôle total, coûts maîtrisés'],
['Plateforme tierce (type Shotgun, DICE)','Découverte intégrée, application existante, coûts initiaux faibles','Marque diluée, données chez le tiers, commissions',[2,2,5,3,3],'Dilue la marque, à éviter comme canal principal'],
['Eventbrite','Déjà utilisé, trafic de découverte, paiements gérés','Frais élevés, identité de marque faible, expérience générique',[2,2,3,3,2],'Garder en canal secondaire seulement'],
['Hybride : propre + tiers sélectif','Propre pour le cœur, tiers pour la découverte ou les gros volumes','Deux sources de vérité à réconcilier',[4,4,4,4,3],'Option de repli si la charge opérationnelle monte']];
const TCRIT=['Contrôle de l\'expérience','Propriété des données','Conversion','Fonctions groupe et transfert','Coût et simplicité'];
const TGAP=[['Wallets Apple/Google','Absent','Haute','Stripe Link + Apple Pay déjà possibles ; billet dans le portefeuille à ajouter'],['Liste d\'attente','Absent','Haute','Table waitlist + e-mail à la remise en vente'],['Transfert nominatif','Absent','Haute','Nouveau QR, ancien invalidé, journal d\'audit'],['Paiement en plusieurs fois (voyages)','Acompte + solde manuel','Moyenne','Échéancier Stripe, rappels J-14 et J-3'],['Billet groupe','Absent','Haute','Un lien, un paiement par membre, un QR par personne'],['Scan hors ligne','En ligne seulement','Moyenne','Liste signée téléchargée avant l\'ouverture'],['Détection de doublons','Unique côté base','OK','Conserver']];
const FEATS=[
// nom, classe, impact, complexité(1-5), notes
['Page événement avec prix total','Essential',5,2,'Date, lieu, prix frais compris, barre d\'achat collée'],
['Paiement sans compte, wallets','Essential',5,2,'Apple Pay, Google Pay, Link ; e-mail seul'],
['Sitemap complet et données Event','Essential',4,1,'Une page par intention, JSON-LD'],
['Mesure complète','Essential',5,2,'GA4, Meta + CAPI, TikTok, UTM, consentement'],
['Sécurité de base','Essential',5,2,'Dossier public dédié, secrets, double authentification'],
['Accessibilité AA','Essential',4,2,'Contrastes, cibles, focus'],
['Pages destinations et saisons','High Impact',4,2,'Rail du mois, voyages, communauté'],
['Filtres de découverte','High Impact',4,2,'Ce soir, ce week-end, voyages, près de moi'],
['Liste d\'attente et alertes','High Impact',4,2,'Retour de stock, prochain palier'],
['Transfert de billet','High Impact',4,3,'Nominatif, QR régénéré'],
['Paiement en plusieurs fois','High Impact',4,3,'Voyages et packages'],
['Billet dans le portefeuille','High Impact',4,3,'Apple Wallet, Google Wallet'],
['Support intégré','High Impact',3,2,'FAQ contextuelle, WhatsApp'],
['Prix groupe lisible','High Impact',3,2,'Total par personne'],
['My Crew','Signature',5,4,'Lien de groupe, paiement séparé, billet par personne'],
['Smart Pass','Signature',4,4,'Composer sa semaine, économie réelle'],
['Aperçu de l\'expérience','Signature',4,3,'Quai, scène, plan, boucle de 5 s'],
['Mode Live','Signature',5,4,'Billet hors ligne, itinéraire, horaires'],
['Passport','Signature',3,3,'Tampons, avantages de retour'],
['Souvenirs','Signature',3,3,'Photos de l\'événement, rappel d\'une date proche'],
['Recommandation par ambiance','Future',3,4,'À tester avec des données réelles'],
['Concierge IA','Future',2,5,'Trop tôt : données insuffisantes'],
['MAKENA World (carte interactive)','Future',2,5,'Effet vitrine, peu d\'effet commercial'],
['Application native','Future',3,5,'Quand la PWA atteint ses limites (notifications iOS, volume)'],
['Marketplace d\'hébergements','Future',2,5,'Hors périmètre à ce stade'],
['Programme d\'ambassadeurs','High Impact',3,3,'Codes personnels, suivi des ventes'],
['Avis vérifiés','High Impact',3,2,'Réservé aux acheteurs']];
const SIG=[
['My Crew','Un lien, une équipe, chacun paie sa part','Le groupe est le moteur de ventes des voyages : on achète parce que les amis achètent.','Création du groupe, invitation, blocage de places 24 h, paiement séparé, billet par personne','Liquidité des places retenues, remboursement de groupe','Part des ventes en groupe, taille moyenne du groupe'],
['Smart Pass','Composer sa semaine, voir l\'économie réelle','Sur les festivals, personne ne sait combien le pack coûte réellement ; le prix net est un argument.','Choix des événements, calcul du prix séparé contre prix pass, mentions d\'indépendance','Risque de confusion avec l\'organisateur officiel','Panier moyen, achats multi-jours'],
['Experience Preview','Voir le quai, la scène, la météo avant d\'acheter','Rassure, réduit les questions, donne envie.','Fiche avec plan, photo du lieu, prévisions, boucle de 5 s','Maintenance des contenus','Temps sur la fiche, conversion'],
['Live Mode','Le billet et tout le jour J dans une seule vue','Le moment de stress est l\'entrée ; l\'enlever crée la confiance.','Billet hors ligne, itinéraire, horaires, aide en un toucher','Mauvais réseau, batterie','Temps d\'entrée, tickets perdus'],
['Passport','Les villes visitées comme des tampons','Récompense la fidélité sans fausse urgence.','Tampons, avantages, accès anticipé','Risque de gadget si les avantages sont faibles','Rachat à 90 jours'],
['Memories','Le souvenir qui ramène l\'acheteur','Les photos de l\'événement sont l\'argument de l\'année suivante.','Galerie privée, lien de partage, rappel d\'une prochaine date','Droit à l\'image, modération','Taux de retour, partages']];
const STACK=[
['Public site','Next.js ou Astro + TypeScript','Rendu serveur pour le SEO, pages d\'événements générées','Astro si le contenu domine'],
['PWA','Manifeste, service worker, push web','Installation facultative, jamais exigée pour acheter','—'],
['Données','Supabase (Postgres, Auth, RLS)','Déjà utilisé ; règles de ligne par défaut refus','—'],
['Paiement','Stripe Embedded Checkout + webhooks','Déjà en place et signé','—'],
['Contenu','CMS headless (Sanity ou Payload)','Équipe éditoriale autonome, image et vidéo gérées','Fichiers Markdown au départ'],
['E-mail','Resend + modèles','Déjà utilisé','—'],
['Mesure','GA4, Meta + CAPI, TikTok, Plausible','Plausible gardé pour un suivi sans cookie','Consentement par catégorie'],
['Hébergement','Netlify, fonctions serveur','Déjà utilisé','Vercel équivalent'],
['Surveillance','Journal d\'erreurs, alertes de paiement','Sentry ou équivalent','—']];
const ROLES=[['Administrateur','Tout, y compris utilisateurs et paiements','Double authentification obligatoire'],['Gestionnaire d\'événements','Créer, modifier, fixer les prix','Pas d\'accès aux remboursements'],['Finance','Commandes, remboursements, exports','Lecture seule sur les événements'],['Accueil / portier','Scan et liste d\'entrée','Aucune donnée de paiement'],['Support','Recherche de commande, renvoi du billet','Aucune modification de prix'],['Marketing','Campagnes, codes, rapports','Pas d\'accès aux données personnelles complètes']];
const PASS=[['Hello','0','Billets et rappels, accès à la liste d\'attente'],['Regular','2 événements','Accès anticipé de 24 h aux ventes'],['Local','5 événements','Réduction sur la prochaine boat party (à valider avec l\'équipe)'],['Insider','10 événements','Invitation à un événement fermé (à valider)']];
const ROAD=[
['P0','Mois 0–1','Sécurité et base','Dossier public dédié, secrets, double authentification, contrastes, cibles, dates'],
['P1','Mois 1–2','Mesure et SEO','GA4, Meta + CAPI, TikTok, sitemap complet, Event, hreflang'],
['P2','Mois 2–4','Nouvelle navigation et pages clés','Accueil, fiches événements, destinations, prix total'],
['P3','Mois 4–6','Conversion groupe','My Crew, liste d\'attente, transfert, échéancier'],
['P4','Mois 6–9','PWA et Live Mode','Manifeste, hors ligne, billet dans le portefeuille, notifications'],
['P5','Mois 9–12','Fidélité','Passport, souvenirs, recommandations simples'],
['P6','Année 2–3','Échelle','Application native si utile, multilingue, nouveaux marchés']];
const BUDGET=[['P0','2–4','4–8','8–15'],['P1','3–6','6–12','12–22'],['P2','12–20','25–40','45–75'],['P3','10–18','20–35','40–65'],['P4','10–18','20–35','40–70'],['P5','6–12','12–22','25–45'],['P6','à définir','à définir','à définir']];
const KPI=[['Conversion fiche → paiement','Nombre de paiements ÷ visites de fiche','Hebdomadaire','HYP : 1,5 % → 3 %'],['Coût d\'acquisition','Dépenses publicitaires ÷ achats','Hebdomadaire','HYP : à mesurer d\'abord'],['Part des ventes en groupe','Achats My Crew ÷ achats totaux','Mensuelle','HYP : 25 % à 12 mois'],['Panier moyen','Revenu ÷ commandes','Mensuelle','Suivre par type'],['Taux d\'abandon du paiement','1 − paiements ÷ paiements démarrés','Hebdomadaire','HYP : < 55 %'],['Rachat à 90 jours','Clients avec 2e achat ÷ clients','Trimestrielle','HYP : 12 %'],['Vitesse de l\'accueil (LCP)','Mesure terrain, 75e centile','Continue','Objectif < 2,5 s'],['Accessibilité','Erreurs critiques de l\'audit','Par version','0 erreur critique'],['Temps d\'entrée','Minutes par personne à la porte','Par événement','HYP : < 20 s'],['Demandes support par 100 billets','Tickets ÷ billets × 100','Mensuelle','HYP : < 4'],['Remboursements','Montants ÷ ventes','Mensuelle','Suivre'],['Installation PWA','Installations ÷ visiteurs mobiles','Mensuelle','HYP : 4 %'],['Abonnés push','Opt-in ÷ installations','Mensuelle','HYP : 35 %'],['Taux de retour','Visiteurs revenus sous 90 jours','Mensuelle','Suivre'],['Note de confiance','Enquête post-achat sur 5','Par événement','Objectif ≥ 4,5']];
const CDC=[['Pages publiques','Accueil, destinations, fiche événement, voyage, pass, aide, légal','Obligatoire'],['Achat','Panier, paiement, confirmation, billet, renvoi','Obligatoire'],['Groupe','Création, invitation, blocage, paiement séparé','Phase 3'],['Compte','Facultatif, e-mail magique, historique','Phase 3'],['PWA','Manifeste, hors ligne, push, billet en cache','Phase 4'],['Back-office','Événements, paliers, commandes, scan, rapports','Phase 2'],['Mesure','Événements GA4, Meta CAPI, TikTok, UTM','Phase 1'],['SEO','Données Event, sitemap, hreflang, redirections','Phase 1'],['Accessibilité','AA, test lecteur d\'écran, navigation clavier','Toutes'],['Légal','CGV, remboursement, forfaits, cookies, données','Avant lancement'],['Qualité','Tests de paiement, de charge, de scan','Phase 3']];
const CRIT=[
['Propriétaire du groupe','Je veux le total, pas une surprise.','Le prix total est dès la fiche ; l\'échéancier est visible.','Vérifier le texte légal des forfaits.'],
['Développeur senior','Trop ambitieux pour 12 mois ?','Phases courtes, Stripe conservé, signature décalée à P3–P4.','Le budget haut suppose une équipe de 3.'],
['Expert conversion','Où est la preuve sociale ?','Photos réelles, avis vérifiés, taille du groupe affichée sans faux compteur.','Rien ne remplace un test A/B avec le trafic réel.'],
['Expert accessibilité','Tout est-il vérifié ?','Contrastes calculés ; audit WCAG complet reste à faire.','Mockups non testés au lecteur d\'écran.'],
['Juriste','Les forfaits tombent-ils sous la directive voyages ?','Un point de vigilance listé dans les risques.','Avis juridique nécessaire avant vente.'],
['Client de 22 ans, Instagram','Pourquoi je cliquerais ?','Pas de compte, un lien de groupe, un billet dans le portefeuille.','Tester le ton avec 8 personnes.']];
const SRCS=BENCH.map(b=>[b[0],b[4]]);
