// Textes d'interface du site (boutons, titres de section, libellés, messages des formulaires) :
// réglage « site:textes » de l'admin (Réglages › Textes). Valeur vide = texte d'origine.
// Mots entre accolades remplacés à l'affichage ({city}, {n}…) ; *mot* = mot en couleur dans un titre.
import { echappe } from './echappe.mjs';

export const CLE = 'site:textes';

/* [clé, texte d'origine, envoyé aux scripts de la page ?] — le texte d'origine sert aussi de libellé dans l'admin. */
export const GROUPES = [
  { cle: 'commun', fr: 'En-tête, menu et pied de page', en: 'Header, menu and footer', champs: [
    ['evitement', 'Skip to content'], ['barre', 'Quick booking'], ['logo', '{name} home'], ['menu', 'Menu', 1], ['en_lecture', 'Now playing'],
    ['face_a', 'Side A'], ['face_b', 'Side B'], ['ecrire', 'Write us a message'], ['email', 'Your email'], ['email_exemple', 'your@email.com'],
    ['haut', 'Back to top ↑'], ['nouvel_onglet', '{name} (opens a new tab)'], ['whatsapp', 'WhatsApp community'],
    ['nav_principale', 'Main'], ['nav_pied', 'Footer'], ['nav_aide', 'Help'], ['fermer', 'Close', 1], ['liste_vide', 'Enter your email to get the code.', 1], ['liste_invalide', 'Check the email: it looks incomplete.', 1],
    ['panier', 'Cart', 1], ['panier_n', 'Cart, {n} tickets', 1], ['reseau', 'Check your connection and try again.', 1], ['panier_titre', 'Your cart'], ['finaliser', 'Checkout'], ['theme', 'Theme'], ['theme_auto', 'Auto'], ['theme_clair', 'Light'], ['theme_sombre', 'Dark'],
  ] },
  { cle: 'partage', fr: 'Repris sur plusieurs pages', en: 'Used on several pages', champs: [
    ['inscrire', 'Get notified'], ['reponses', 'Quick *answers.*'], ['discussion', 'Hey! What would you like to know?'], ['questions', 'Questions'], ['prochain', 'Next: {title}'],
    ['jours', 'days'], ['heures', 'hrs'], ['minutes', 'min'], ['secondes', 'sec'], ['type_jour', 'Day'], ['type_nuit', 'Night'], ['type_bateau', 'Boat'],
    ['tenue', 'Dress code'], ['par_personne', '/ person'], ['complet', 'Sold out', 1], ['en_vente', 'On sale'], ['reserver', 'Book now'],
  ] },
  { cle: 'evenement', fr: 'Page d’une soirée', en: 'Party page', champs: [
    ['jour', 'Day party'], ['nuit', 'Night party'], ['bateau', 'Boat party'],
    ['billets', 'Get tickets'], ['billets_des', 'Get tickets · from {price}'], ['suite', 'See the next edition'], ['fini', 'This party is over.'],
    ['toutes', 'All {festival} parties'], ['avant', 'until the doors open'],
    ['date', 'Date'], ['heure', 'Time'], ['lieu', 'Venue'], ['adresse', 'Address'], ['age', 'Age'], ['age_texte', '{age}+ with photo ID'],
    ['programme', 'Line-up'], ['attendre', 'What to expect.'], ['admettre', 'Admit one'],
    ['palier_bas', ' · almost gone at this price', 1], ['lieu_annonce', 'Venue to be announced'], ['artiste', 'Artist'], ['palier_puis', ' · then {price}', 1],
    ['choisir', 'Pick your *tickets.*'], ['entree', 'General admission'], ['releases', 'Ticket releases'],
    ['r_fini', 'Sold out', 1], ['r_vente', 'On sale', 1], ['r_ouv', 'Opening', 1], ['r_suite', 'Next', 1], ['r_der', 'Last', 1],
    ['r_fin', 'Ends {date}', 1], ['r_fin_auj', 'Ends today', 1], ['r_termine', 'Ended', 1],
    ['vendu', '{pct}% sold', 1], ['ensuite', ' · {name} next', 1], ['peu', 'A few left at this price', 1], ['max', '{max} max per order', 1],
    ['total', 'Total'], ['vide', 'Add a ticket to start', 1], ['billet_1', '1 ticket', 1], ['billets_n', '{n} tickets', 1],
    ['ajouter', 'Add to cart'], ['payer', 'Checkout', 1], ['plus', 'Add one, {name}'], ['moins', 'Remove one, {name}'],
    ['ld_kicker', 'Makena · {city} {year}'], ['ld_date', 'Date'], ['ld_portes', 'Doors'], ['ld_ville', 'City'], ['ld_entree', 'Entry'],
    ['ld_des', 'From'], ['ld_frais', '+ fee', 1], ['ld_confiance', 'Secure payment · Apple Pay · Google Pay · Tickets by email'],
    ['ld_releases', 'Prices go up'], ['ld_choisir', 'Pick how many in the open release.'], ['ld_payer', 'Checkout · {total}', 1], ['ld_soiree_1', '1 party', 1], ['ld_soirees_n', '{n} parties', 1], ['ld_ligne_moins', 'One less for {name}', 1], ['ld_ligne_plus', 'One more for {name}', 1], ['ld_ligne_retirer', 'Remove {name}', 1], ['ld_offre_1', 'One more party for {diff}.', 1], ['ld_offre_n', '{n} more parties for {diff}.', 1], ['ld_offre_tout', 'All {n} parties for {diff} more.', 1], ['ld_offre_detail', '{name}: {n} parties, {price} instead of {was}', 1], ['ld_offre_detail_court', '{name}: {n} parties, {price}', 1], ['ld_offre_switch', 'Switch to pass', 1], ['ld_ouvert', 'Now', 1],
    ['ld_qui', 'Who is Makena?'], ['ld_qui_titre', 'Join *{n}* people who party with Makena.'], ['ld_qui_texte', 'Afrobeats & Caribbean parties and group trips, from {from} to {city}.'],
    ['ld_evenements', 'events'], ['ld_villes', 'cities'], ['ld_voyages', 'group trips'], ['ld_encore', '{city} again'],
    ['ld_soiree', 'The night'], ['ld_vibe', 'The vibe'], ['ld_vibe_texte', 'Photos from past Makena nights.'],
    ['ld_infos', 'Know before you go'], ['ld_ou', 'Where'], ['ld_billets', 'Tickets'], ['ld_billets_texte', 'QR code by email'],
    ['ld_semaine', 'Make it a week'], ['ld_semaine_texte', 'Same week, same crew. Add a night in one tap.'], ['ld_ajout', 'Add · {price}', 1], ['ld_ajoute', 'Added', 1], ['ld_programme', 'See the programme'],
    ['ld_amis', 'Coming with friends?'], ['ld_amis_texte', 'Send the party to your crew, or book together and everyone pays their own share.'],
    ['ld_envoyer', 'Send to friends'], ['ld_copie', 'Link copied', 1], ['ld_ensemble', 'Book together'],
  ] },
  { cle: 'festival', fr: 'Page d’une destination', en: 'Destination page', champs: [
    ['presente', 'Makena presents · {country}'], ['photo', 'Makena party in {city}'], ['avant', 'until the first party'], ['bp_debut', 'First party'], ['bp_fin', 'Last party'], ['bp_jour', 'One day only'], ['bp_jours', '{n} days'], ['bp_jour1', '1 day'],
    ['un', '{n} event'], ['plusieurs', '{n} events'],
    ['filtre', 'Filter the {year} events by day'], ['tous_jours', 'All days'], ['tous', 'All'], ['tenue', 'Dress code: {dress}'],
    ['ambiance', 'The vibe'], ['photos', 'Photos from Makena parties, scroll sideways'],
    ['guides', 'Plan your *week.*'], ['plus_loin', 'Go deeper'], ['guide', 'Guide'],
    ['age_id', '{age}+ with photo ID'], ['au_panier', '✓ In cart · {n}', 1], ['ajouter_plus', 'Add more', 1], ['ligne_moins', 'One less for {name}', 1], ['ligne_plus', 'One more for {name}', 1], ['ligne_retirer', 'Remove {name}', 1], ['details', 'Details', 1], ['masquer', 'Hide details', 1], ['soiree_1', '1 party', 1], ['soirees_n', '{n} parties', 1], ['barre', 'Your tickets', 1],
    ['programme', 'The *programme.*'], ['voir_programme', 'See the programme'], ['billets_unite', 'Get single tickets'], ['partager', 'Copy the link to {name}'], ['copie', 'Link copied', 1], ['copie_ko', 'Copy this link: {url}', 1], ['offre_1', 'One more party for {diff}.', 1], ['offre_n', '{n} more parties for {diff}.', 1], ['offre_tout', 'All {n} parties for {diff} more.', 1], ['offre_detail', '{name}: {n} parties, {price} instead of {was}', 1], ['offre_detail_court', '{name}: {n} parties, {price}', 1], ['offre_switch', 'Switch to pass', 1], ['hausse', 'Today’s release price. The next release costs more.', 1], ['populaire', 'Most popular', 1], ['des', 'From {price}'], ['vente_le', 'Tickets on sale {date}'], ['commander', 'Get tickets'], ['commander_n', 'Get tickets for {name}'], ['lineup', 'Line-up: {names}'], ['bientot', 'On sale {date}'], ['pas_encore', 'Not on sale yet'], ['lire_guide', 'Read the guide'],
  ] },
  { cle: 'passes', fr: 'Packages (pass) d’une page destination', en: 'Destination page passes', champs: [
    ['titre', 'Pick your *pass.*'], ['unite', 'Just one night? Single tickets are in the programme'], ['nombre', '{n} parties of your choice'],
    ['tout', 'Every party of the week · {n}'], ['jour', 'Day parties'], ['nuit', 'Night parties'], ['bateau', 'Boat party'],
    ['inclus', 'Included'], ['non_inclus', 'Not included'], ['choisir', 'Choose your {n} parties', 1], ['changer', 'Change my picks', 1],
    ['aucun', 'No party picked yet', 1], ['vos', 'Your parties'], ['prendre', 'Get the {name}'], ['ajoute', '{name} added to your cart', 1],
    ['feuille', 'Choose {n} parties', 1], ['aide', 'One party or several: all different, the same night with your crew, or a mix.'],
    ['reste', '{n} left to place', 1], ['plein', 'All {n} placed. Remove one to swap it.', 1], ['pret', 'All set', 1],
    ['valider', 'Add to cart', 1], ['reserver', 'Book your spot', 1], ['vos_n', 'Your {n} parties', 1], ['pret_c', 'Ready', 1], ['moins', 'Remove one ticket, {name}', 1], ['plus', 'Add one ticket, {name}', 1],
    ['puis', 'Next release: {price}', 1], ['epargne', 'Save {price} vs single tickets', 1], ['peu', 'A few tickets left at this price', 1], ['pct', '{pct}% left at this price', 1], ['fin', '{release} ends {date}', 1], ['fin_auj', '{release} ends today', 1], ['termine', 'Ended', 1], ['seuls', 'in single tickets'], ['par_entree', '{price} per party', 1], ['suite', 'More to come'],
    ['complet', 'Sold out', 1], ['barre', 'Passes from {price}'], ['cta', 'Get a pass'], ['fomo', 'Prices rise each release. Lock yours now.'], ['nt_k', 'Early access'], ['nt_t', 'Hear first, before tickets go public.'], ['phases', 'Price releases'], ['devise', 'Please checkout tickets in one currency at a time.', 1],
  ] },
  { cle: 'liste', fr: 'Get notified (e-mail seul) et liste d’attente', en: 'Get notified (email only) and waitlist', champs: [
    ['notif_t', 'Get notified', 1], ['notif_p', 'Leave your email. You hear first when tickets go on sale.', 1],
    ['attente', 'Join the waitlist', 1], ['attente_p', 'This party is sold out. Leave your email: if places open up, you hear first.', 1],
    ['email', 'Email', 1], ['envoyer', 'Notify me', 1], ['envoi', 'Sending…', 1], ['ok', 'You’re on the list.', 1],
    ['invalide', 'Enter a valid email address.', 1], ['erreur', 'We could not save your email. Please try again.', 1],
    ['billet_p', 'Be first to know when {city} opens.'], ['billet_p_villes', 'Pick your cities. You hear first when tickets open.'], ['billet_envoyer', 'Tell me first', 1], ['billet_q', 'What are you coming for?'], ['billet_option', 'Optional'], ['billet_choix', 'Afrobeats, Amapiano, Boat party'],
    ['billet_spam', 'No spam: only Makena events.'], ['billet_ok', 'You’re on the {city} list.'], ['billet_suite', 'We email you as soon as tickets go on sale.'], ['billet_inviter', 'Invite a friend', 1], ['billet_lien', 'Link copied', 1],
    ['billet_plus', 'Add my name and WhatsApp (optional)'], ['billet_prenom', 'First name'], ['billet_tel', 'WhatsApp'], ['billet_garder', 'Save', 1], ['billet_garde', 'Saved. See you there!'],
    ['billet_tel_err', 'Start with your country code, like +33 or +1.', 1], ['billet_plus_err', 'We could not save this. Please try again.', 1],
  ] },
  { cle: 'avis', fr: 'Avis des clients (page destination)', en: 'Guest reviews (destination page)', champs: [
    ['titre', 'Guest *reviews.*'], ['moyenne', '{avg} out of 5 · {n} reviews', 1], ['form_t', 'How was your night?', 1], ['form_p', 'Your review helps the next guests pick their nights.', 1],
    ['note', 'Your rating', 1], ['etoile', '{n} stars', 1], ['prenom', 'First name (shown with your review)', 1], ['texte', 'Your review (optional)', 1],
    ['envoyer', 'Post my review', 1], ['envoi', 'Sending…', 1], ['merci', 'Thank you! Your review is saved.', 1], ['choisir', 'Pick 1 to 5 stars.', 1],
    ['erreur', 'We could not save your review. Please try again.', 1], ['lien', 'This review link is not valid.', 1], ['deja', 'You already reviewed this night. Reviews can be changed for 7 days.', 1],
  ] },
  { cle: 'groupe', fr: 'Paiement groupé (un lien par ami)', en: 'Group payment (one link per friend)', champs: [
    ['nouveau_t', 'Split it with your friends', 1], ['nouveau_p', 'Each friend gets their own link and pays their share. We hold the spots for 48 hours at today’s price.', 1],
    ['vous', 'You', 1], ['ami', 'Friend {n}', 1], ['compte', '{n} people · each pays their share', 1], ['prenom', 'First name', 1], ['email', 'Email', 1],
    ['creer', 'Hold our spots', 1], ['envoi', 'Saving…', 1], ['prenom_requis', 'Enter a first name.', 1], ['email_invalide', 'Enter a valid email address.', 1],
    ['titre', 'Your group', 1], ['equipe', 'This crew’s parties', 1], ['delai', 'Unpaid spots go back on sale on {deadline}.', 1], ['part', 'Your share: {amount} + card fee', 1],
    ['payer', 'Pay my share', 1], ['payer_pour', 'Pay for {name}', 1], ['copier', 'Copy {name}’s link', 1], ['copie', 'Link copied', 1], ['partager', 'Share {name}’s link', 1],
    ['paye', 'Paid', 1], ['attente', 'Waiting', 1], ['libere', 'Back on sale', 1], ['moi', 'you', 1],
    ['tout_paye', 'Everyone has paid. Tickets are on their way by email.', 1], ['fini', 'The payment window is closed.', 1],
    ['ouvre', 'Opening payment…', 1], ['erreur', 'Something went wrong. Please try again.', 1], ['reseau', 'Check your connection and try again.', 1], ['lien_mort', 'This group link doesn’t work. Ask your friend to send it again.', 1],
    ['payes', '{paid} of {count} paid', 1], ['tient', 'Spots held', 1], ['ta_part', 'Your share', 1], ['frais', '+ card fee', 1],
    ['lien_court', 'Share link', 1], ['copier_court', 'Copy link', 1], ['retirer', 'Remove', 1],
    ['retirer_t', 'Remove {name}?', 1], ['retirer_p', '{name}’s spot goes back on sale now and {name} gets an email.', 1], ['retirer_ok', 'Remove {name}', 1], ['garder_ami', 'Keep {name}', 1],
    ['annuler', 'Cancel the group', 1], ['annuler_note', 'Unpaid spots go back on sale. Paid tickets stay valid.', 1],
    ['confirmer_t', 'Cancel this group?', 1], ['confirmer_p', 'Unpaid spots for {event} go back on sale now. Paid tickets stay valid. Friends who haven’t paid get an email.', 1],
    ['ajouter', 'Add a friend', 1], ['ajouter_ok', 'Add to the group', 1], ['ajout', 'Adding…', 1],
    ['autre', 'Add another party', 1], ['autre_p', 'Same people, a new link each for the party you pick.', 1], ['autre_vide', 'No other party is on sale right now.', 1], ['autre_b', '{event} · {amount} each', 1],
    ['garder', 'Keep the group', 1], ['annule', 'This group was cancelled. Unpaid spots are back on sale; paid tickets stay valid.', 1], ['annule_tag', 'Cancelled', 1],
  ] },
  { cle: 'voyage', fr: 'Page d’un voyage et liste des voyages', en: 'Trip page and trips list', champs: [
    ['fini_statut', 'Done'], ['interet_statut', 'Interest list open'], ['etiquette', 'Makena group trip'], ['avant', 'until we fly'],
    ['voir_suite', 'See {title}'], ['fini', 'This trip is over.'], ['complet', 'Sold out.'], ['prochain', 'Next: {title},'],
    ['voir_prix', 'See prices'], ['acheter', 'Buy now'], ['populaire', 'Most popular'], ['panier', 'Your cart'], ['prix', 'Prices.'],
    ['semaine', 'How the *week looks.*'], ['jour', 'Day {n}'], ['inclus', 'Everything’s *covered.*'], ['non_inclus', 'Not included'],
    ['chambre', 'Room preference'], ['combien', 'How many people, you included?'], ['seul', 'Just me'], ['deux', '2 people'], ['trois', '3 people'],
    ['quatre', '4+ people'], ['whatsapp', 'Join the WhatsApp group'], ['suffixe', 'Makena Group Trips'],
    ['liste', 'Group Trips'], ['arrivee', 'Check-in'], ['depart', 'Check-out'], ['duree', '{d} days · {n} nights'], ['par_nuit', '{price} a night'], ['garder', 'Hold this room'], ['comparer', 'What each package includes'], ['compris', 'Included'], ['pas_compris', 'Not included'], ['galerie', 'Moments from the *trip.*'], ['instagram', 'On *Instagram.*'], ['voir_insta', 'Watch on Instagram'], ['rejoindre', 'Join the list'], ['voir', 'See the trip'], ['recap', 'See the recap'], ['des', 'From'], ['passes', 'Past *trips.*'],
    ['erreur_tel', 'Enter a phone number we can reach you on.', 1], ['erreur_pays', 'Choose your country.', 1],
    ['erreur_envoi', 'We could not save your details. Check your connection and try again.', 1],
  ] },
  { cle: 'reservation', fr: 'Réservation d’un séjour', en: 'Trip booking', champs: [
    ['choisir', 'Choose your room'], ['choisir_titre', 'Choose your *room.*'], ['chambre', 'Room'],
    ['acompte_solde', '{deposit} to reserve{fee} · {balance} balance'], ['frais_carte', ' + {fee} card fee'], ['combien', 'How many people are you booking for?'],
    ['moi', 'just me'], ['personnes', 'people'], ['choisir_dabord', 'Choose a room first', 1], ['titre', 'Book your spot'],
    ['confirmer', 'Confirm your booking'], ['details', 'Enter guest details'], ['invites', 'Guest details'], ['retour', 'Back'],
    ['verifier', 'Review'], ['payer_titre', 'Review and pay'], ['paiement', 'Payment'], ['acompte', 'Deposit only'],
    ['acompte_sous', 'Pay the balance later'], ['complet', 'Pay in full'], ['complet_sous', 'No balance due'],
    ['payer', 'Proceed to payment', 1], ['securiser', 'Secure your spot'], ['reference', 'Your booking reference is:'],
    ['groupe', 'Join the group chat'], ['suffixe', 'Makena'],
    ['combien_court', 'How many people?', 1], ['billet_confirme', 'Booking confirmation sent by email.'], ['billet_un', '{n} guest', 1], ['billet_plus', '{n} guests', 1], ['reserver_un', 'Reserve {n} spot · {amount} deposit', 1],
    ['reserver_plus', 'Reserve {n} spots · {amount} deposit', 1], ['solde_du', '{amount}/person due by {date}', 1],
    ['aujourdhui', 'Charged today: {today} · Balance: about {balance} (+ processing fee when due)', 1],
    ['invites_un', '{n} person: fill in details for each guest', 1], ['invites_plus', '{n} people: fill in details for each guest', 1],
    ['invite', 'Guest {n}', 1], ['invite_principal', 'Guest {n} (primary contact)', 1],
    ['erreur_invite', 'Guest {n}: enter a first name and a valid email.', 1], ['erreur_tel', 'Guest 1: enter a phone number and a country.', 1],
    ['principal', 'Primary: {name} · {email}', 1], ['erreur_conditions', 'Accept the deposit terms to continue.', 1],
    ['paie_acompte', 'Paying {amount} deposit + {fee} processing fee', 1], ['paie_complet', 'Paying {amount} in full + {fee} processing fee', 1],
    ['chargement', 'Loading…', 1], ['erreur_serveur', 'Server error ({status}). Try again.', 1], ['erreur_connexion', 'Connection error. Try again.', 1],
    ['ferme_titre', 'Bookings are *closed.*'], ['ferme_texte', 'This trip can no longer be booked online. Already booked? Your emails have everything you need.'], ['ferme_bouton', 'See our trips'],
    ['stripe_chargement', 'Loading payment form…', 1], ['stripe_erreur', 'The payment form did not load. Try again.', 1],
    ['stripe_reseau', 'The payment form did not load. Check your connection and try again.', 1],
    ['stripe_encore', 'Try again', 1],
    ['forfait', 'Your package'], ['qui', 'Who’s coming'], ['seul', 'Just me'], ['seul_sous', 'We match you'], ['deux', 'Me + 1'], ['deux_sous', 'Share a room'],
    ['equipe', 'My crew'], ['equipe_sous', '3 and more'], ['places', 'Seats'], ['places_sous', 'You included'],
    ['place_moins', 'Remove a seat'], ['place_plus', 'Add a seat'], ['ski', 'Add the ski day'], ['ski_sous', '{amount} per person, paid today'],
    ['ski_moins', 'Remove a ski pass'], ['ski_plus', 'Add a ski pass'], ['comment', 'How to pay'], ['mode_acompte', 'Deposit'],
    ['mode_acompte_sous', '{amount} per person'], ['mode_complet_sous', 'One payment'], ['votre', 'Your booking'], ['du', 'Due today'],
    ['ligne_sejour', '{n} × {amount}', 1], ['ligne_ski', 'Ski day pass × {n}', 1], ['ligne_frais', 'Card fee', 1], ['ligne_solde', 'Balance by {date}', 1],
    ['reserver_un_total', 'Reserve {n} spot · {amount} today', 1], ['reserver_plus_total', 'Reserve {n} spots · {amount} today', 1],
    ['recap_ski', 'Ski day pass × {n}: {amount}', 1], ['aujourdhui_complet', 'Charged today: {today} · No balance due', 1],
  ] },
  { cle: 'formulaires', fr: 'Champs et messages des formulaires', en: 'Form fields and messages', champs: [
    ['carte_titre', 'Guest list'], ['carte_nom', 'Your name'], ['carte_ligne', 'Early access · First-buyer offers'], ['prenom', 'First name'], ['nom', 'Last name'], ['nom_option', 'Last name (optional)'], ['email', 'Email'], ['telephone', 'Phone'],
    ['pays', 'Country'], ['choisir_pays', 'Select country'], ['indicatif', 'Country code'], ['indicatif_autre', 'Other'], ['indicatif_saisie', 'Your country code'], ['instagram', 'Instagram/TikTok (optional)'],
    ['instagram_exemple', '@yourhandle'], ['ville', 'City'], ['connu', 'How did you hear about Makena? (optional)'], ['choisir', 'Select one'],
    ['connu_ami', 'A friend'], ['connu_venu', 'Attended a Makena event'], ['connu_flyer', 'Flyer / poster'], ['connu_autre', 'Other'],
    ['pourquoi', 'Why do you want to join?'], ['pourquoi_aide', 'Your community, how you’d share our events. 20 characters minimum.'],
    ['voir_evenements', 'See upcoming events'], ['prochain_evenement', 'Next event'],
    ['envoi', 'Sending…', 1], ['erreur_email_vide', 'Enter your email.', 1], ['erreur_email', 'Enter an email like name@example.com.', 1],
    ['erreur_prenom', 'Enter your first name.', 1], ['erreur_nom', 'Enter your last name.', 1],
    ['erreur_tel', 'Enter 6 to 15 digits, without the country code.', 1], ['erreur_indicatif', 'Enter your country code, like +212.', 1],
    ['erreur_ville', 'Enter your city.', 1], ['erreur_pourquoi', 'Tell us a bit more: 20 characters minimum.', 1],
    ['deja_inscrit', 'This email is already on the list. Use another email to sign up a friend.', 1],
    ['erreur_candidature', 'We could not send your application. Try again in a minute.', 1],
    ['erreur_reseau', 'We could not send this. Check your connection and try again.', 1],
    ['ml_nouveau', 'New message'], ['ml_a', 'To'], ['ml_equipe', 'Makena crew'], ['ml_de', 'From'], ['ml_objet', 'Subject'], ['ml_sujet', 'Make me an ambassador'],
    ['ml_corps', 'Hi Makena, I’m {first} {last} from {city}, and I’m {handle} on Instagram/TikTok. I’d be a great ambassador because'],
    ['ml_mots', 'a few words…'], ['ml_ps', 'P.S. I heard about Makena from'], ['ml_delai', 'Reply in 2–3 business days'],
    ['cv_avance', 'Your progress'], ['cv_nom', 'Hi! What’s your name?'], ['cv_email', 'Nice to meet you{name}. Which email should we reply to?'],
    ['cv_sujet', 'What is it about?'], ['cv_message', 'Go ahead, we’re listening.'], ['cv_suivant', 'Next'], ['cv_modifier', 'Change this answer', 1],
    ['nom_complet', 'Your name'], ['sujet', 'Topic'], ['sujet_billets', 'Tickets'], ['sujet_voyages', 'Group trips'], ['sujet_remboursement', 'Refunds'],
    ['sujet_partenariat', 'Partnership / press'], ['sujet_autre', 'Something else'], ['message', 'Your message'], ['message_aide', 'Add your ticket or booking code if you have one.'],
    ['erreur_nom_complet', 'Enter your name.', 1], ['erreur_message', 'Write at least 10 characters.', 1], ['erreur_message_envoi', 'We could not send your message. Try again in a minute.', 1], ['erreur_inscription', 'We could not sign you up. Try again in a minute.', 1],
  ] },
  { cle: 'accueil', fr: 'Page d’accueil', en: 'Home page', champs: [
    ['a_la_une', 'Featured'], ['afficher', 'Show'], ['tous', 'All'], ['en_vente', 'On sale'], ['bouton_vente', 'Get tickets →'], ['vente_le', 'On sale {date}'], ['vente_bientot', 'On sale soon'], ['a_venir', 'Upcoming events, scroll'],
    ['par_jour', 'Events per day'], ['evenements', 'events'], ['prochain_aria', '{title} in {city}, {dates}'], ['passes', 'Past events, scroll'], ['galerie', 'Content from past events: it plays by itself, swipe or use the arrow keys'], ['photo_n', 'Item {n} of {total}'], ['rejouer', '{label} {value}, tap to replay'],
    ['liste_vide', 'Enter your email to get on the list.', 1],
    ['cd_j', 'days'], ['cd_h', 'hrs'], ['cd_m', 'min'], ['cd_s', 'sec'],
  ] },
  { cle: 'pages', fr: 'Guides et pages de texte', en: 'Guides and text pages', champs: [
    ['guide', 'Makena guide'], ['prochaine', 'Next edition'], ['lire', 'Read *next.*'], ['sommaire', 'On this page'], ['maj', 'Last updated {date}'], ['voir_soiree', 'See the party →'],
    ['vente_tout', 'On sale for *{year}.*'], ['vente_nuit', 'Night parties on sale for *{year}.*'], ['vente_jour', 'Day parties on sale for *{year}.*'], ['vente_bateau', 'Boat parties on sale for *{year}.*'], ['vente_semaine', 'The {year} week, *on sale.*'],
    ['sans_type', 'No party of this kind is on the {year} programme yet. Here is everything already on sale that week.'], ['an_dernier', 'Last year, *{year}.*'],
  ] },
  { cle: 'panier', fr: 'Panier', en: 'Cart', champs: [
    ['titre', 'Your cart', 1], ['fermer', 'Close cart', 1], ['un_article', '1 item', 1], ['n_articles', '{n} items', 1],
    ['vide', 'Your night starts here.', 1], ['vide_texte', 'Each release sells out, and the next one costs more.', 1], ['voir', 'See events on sale', 1],
    ['sugg', 'Complete your week', 1], ['sugg_vide', 'Lock in today’s price', 1], ['ajouter', 'Add {name} to cart', 1],
    ['offre_1', 'One more party for {diff}.', 1], ['offre_n', '{n} more parties for {diff}.', 1], ['offre_tout', 'All {n} parties for {diff} more.', 1], ['offre_detail', '{name}: {n} parties, {price} instead of {was}', 1], ['offre_detail_court', '{name}: {n} parties, {price}', 1], ['offre_switch', 'Switch to pass', 1],
    ['chacun', '{price} each', 1], ['retirer', 'Remove {name}', 1], ['moins', 'Decrease', 1], ['plus', 'Increase', 1],
    ['absent', 'This ticket is no longer available', 1], ['absent_texte', 'Remove it to continue.', 1], ['retirer_absent', 'Remove unavailable ticket', 1], ['retire_complet', '{names} sold out and was removed from your cart.', 1], ['retire_ferme', '{names} is no longer on sale and was removed from your cart.', 1],
    ['frais', 'Processing fee', 1], ['total', 'Total', 1], ['payer', 'Checkout', 1], ['payer_total', 'Checkout · {total}', 1], ['glisser', 'Slide right or tap to pay', 1], ['code_promo', 'Promo or referral code', 1], ['code_option', 'Optional', 1], ['code_appliquer', 'Apply', 1], ['code_retirer', 'Remove', 1], ['code_retirer_aria', 'Remove code {code}', 1], ['code_verif', 'Checking…', 1], ['paiement_chargement', 'Loading secure checkout…', 1], ['billet_fenetre', 'Secure checkout', 1], ['billet_fermer', 'Close checkout', 1], ['billet_affiches', 'Your parties', 1], ['billet_au', 'to', 1], ['billet_qr', 'QR code sent by email', 1], ['billet_qrs', 'QR codes sent by email', 1], ['billet_soirees', '{n} parties', 1], ['billet_garde', 'Your ticket is held for 30 minutes.', 1], ['billet_gardes', 'Your {n} tickets are held for 30 minutes.', 1], ['billet_garde_pass', 'Your spots are held for 30 minutes.', 1], ['code_ligne', 'Code {code}', 1], ['code_parrain', 'Referral code added. Your ambassador gets the credit.', 1], ['code_vide', 'Enter a promo code.', 1], ['code_panne', 'We couldn’t check this code. Please try again.', 1], ['n_billet', '{n} ticket', 1], ['n_billets', '{n} tickets', 1],
    ['groupe_t', 'Coming with friends?', 1], ['groupe_p', 'Each pays {price} with their own link.', 1], ['groupe_b', 'Split it {count} ways →', 1], ['groupe_moi', 'Y', 1],
    ['fois_titre', 'How do you want to pay?', 1], ['fois_plein', 'Pay in full', 1], ['fois_n', 'Pay in {n}', 1], ['fois_auj', '{amount} today', 1], ['fois_aujourdhui', 'Today', 1],
  ] },
  { cle: 'commande', fr: 'Paiement réussi et page billet', en: 'Payment success and ticket page', champs: [
    ['aide', 'If you do not receive the QR code, write us a message: {contact}.', 1], ['billet', 'Makena ticket', 1], ['palier', 'Tier', 1],
    ['date', 'Date', 1], ['heure', 'Time', 1], ['lieu', 'Location', 1], ['qr', 'QR code for {code}', 1], ['code', 'Ticket code', 1],
    ['ouvrir', 'Open ticket page', 1], ['aucune', 'No order found', 1], ['rembourse', 'This order was refunded', 1], ['rembourse_texte', 'Its tickets are no longer valid.', 1], ['rembourse_aide', 'A question? Write us a message: {contact}.', 1],
    ['sans_session', 'No session ID found. If you completed a purchase, check your email for your tickets.', 1],
    ['chargement', 'Loading your tickets…', 1], ['erreur_billets', 'Unable to load tickets.', 1], ['reussi', 'Payment successful', 1],
    ['pret', 'Your tickets are ready. See you at the event!', 1], ['evenement', 'Event', 1], ['nom', 'Name', 1], ['invite', 'Guest', 1],
    ['email', 'Email', 1], ['montant', 'Amount paid', 1], ['billets', 'Tickets', 1],
    ['merci', 'Thanks for your purchase of {items}. Please check your email for your ticket information.', 1],
    ['un_billet', 'ticket', 1], ['plusieurs_billets', 'tickets', 1], ['envoye', 'Your ticket email has been sent automatically.', 1],
    ['probleme', 'Something went wrong', 1], ['bientot', '{error} — if you completed payment, your tickets will arrive by email shortly.', 1],
    ['coupure', 'Connection lost. Reload this page', 1], ['reseau', 'Check your connection and try again.', 1], ['sans_code', 'Missing ticket code.', 1], ['erreur_billet', 'Unable to load ticket.', 1],
    ['rt_titre', 'Find my tickets', 1], ['rt_sous', 'Lost the email with your tickets? We send it again.', 1], ['rt_label', 'Your email', 1],
    ['rt_aide', 'We send a link to each of your upcoming tickets to the email used at checkout.', 1], ['rt_bouton', 'Email me my tickets', 1],
    ['rt_invalide', 'Enter a valid email address.', 1], ['rt_envoi', 'Sending…', 1], ['rt_trop', 'Too many tries. Wait a few minutes, then try again.', 1],
    ['rt_erreur', 'We could not send the email. Try again.', 1], ['rt_ok', 'If tickets match {email}, they are in your inbox in a minute. Check your spam folder too.', 1],
    ['merci_nom', 'Thank you, {name}!', 1], ['merci_sans', 'Thank you!', 1], ['en_route', 'You’re going to {city}.', 1], ['reserve', 'Your night is booked.', 1],
    ['prets', 'Your {n} tickets are ready.', 1], ['pret_un', 'Your ticket is ready.', 1], ['envoye_a', 'Also sent to {email}.', 1],
    ['voir_qr', 'Show QR codes', 1], ['voir_qr_un', 'Show QR code', 1], ['masquer_qr', 'Hide QR codes', 1], ['et_autres', '{name} + {n} more', 1],
    ['o_semaine', 'Complete your {city} week', 1], ['o_semaine_fl', 'Lock today’s price before the next release.', 1],
    ['o_release', '{release} is almost gone', 1], ['o_release_fl', 'Next release: {next} a night. Lock {now} now.', 1], ['o_release_fl_court', 'Lock {now} before it goes.', 1],
    ['o_vite', '{name} is selling fast', 1], ['o_vite_fl', 'Add it before it sells out.', 1],
    ['o_jours', '{city} starts in {n} days', 1], ['o_demain', '{city} starts tomorrow', 1], ['o_jours_fl', 'Book your other nights before the week starts.', 1],
    ['o_suivant', 'Your next stop: {city}', 1], ['o_suivant_fl', 'Tickets are on sale now.', 1],
    ['voir_tout', 'See all', 1], ['ajouter', '+ Add · {price}', 1], ['ajoute', 'Added', 1], ['ajouter_aria', 'Add {name} to cart, {price}', 1],
    ['copie', 'Link copied.', 1], ['qr_court', 'QR codes', 1], ['calendrier', 'Calendar', 1],
    ['pass_elite', 'Elite Pass', 1], ['pass_trois', '3X Access', 1], ['vip_soirees', '{n} parties · 1 QR code', 1], ['vip_scan', 'scanned once at each party', 1],
    ['invit_titre', 'Bring {n}, party free', 1], ['invit_progres', '{done} of {n} nights booked by friends', 1], ['invit_progres_c', '{done} of {n} nights booked', 1],
    ['invit_copier', 'Copy my link', 1], ['invit_envoyer', 'Send my link', 1], ['invit_ambassadeur', 'Become an ambassador', 1],
    ['story_titre', 'Show you’re going', 1], ['story_partager', 'Share to story', 1], ['story_modifier', 'Edit my story card', 1], ['story_fenetre', 'Your story card', 1],
    ['story_nom', 'Show my name', 1], ['story_couleur', 'Colour', 1], ['story_photo', 'New photo', 1], ['story_lien', 'Copy event link', 1],
    ['story_va', 'is going', 1], ['story_seul', 'I’m going', 1], ['story_enregistree', 'Image saved. Link copied: paste it on your story.', 1], ['fermer', 'Close', 1],
    ['story_ajouter', 'Add my photo', 1], ['story_changer', 'Change my photo', 1], ['story_prive', 'Your photo stays on your phone.', 1], ['story_zoom', 'Zoom', 1], ['story_cadrer', 'Drag to move, pinch to zoom', 1],
    ['story_illisible', 'We can’t open this photo. Try another one, or take a screenshot of it.', 1], ['story_appuyer', 'Press and hold your card to save it.', 1],
    ['groupe', 'Coming with friends?', 1], ['groupe_d', 'Book together: each friend pays their part', 1],
  ] },
];

export const DEFAUTS_TEXTES = Object.fromEntries(GROUPES.map(g => [g.cle, Object.fromEntries(g.champs.map(([k, v]) => [k, v]))]));
const CLIENT = GROUPES.flatMap(g => g.champs.filter(c => c[2]).map(([k]) => [g.cle, k]));

const L = (fr, en) => ({ fr, en });
const AIDE = L('Vide : le texte d’origine (en titre du champ). Les mots entre accolades, ex. {city}, sont remplacés à l’affichage ; *mot* s’affiche en couleur.',
  'Empty: the original text (the field title). Words in braces, e.g. {city}, are replaced when shown; *word* shows in colour.');
export const SCHEMA_TEXTES = GROUPES.map(g => ({ cle: g.cle, type: 'groupe', replie: true, libelle: L(g.fr, g.en), aide: AIDE,
  champs: g.champs.map(([k, v]) => ({ cle: k, type: 'texte', libelle: L(v, v), max: 300 })) }));

/** Fusionne un réglage enregistré avec les textes d'origine : clé inconnue ignorée, vide ou non-texte = origine. */
export function fusionner(reglage) {
  const r = reglage && typeof reglage === 'object' ? reglage : {};
  return Object.fromEntries(GROUPES.map(g => {
    const s = r[g.cle] && typeof r[g.cle] === 'object' ? r[g.cle] : {};
    return [g.cle, Object.fromEntries(g.champs.map(([k, v]) => [k, typeof s[k] === 'string' && s[k].trim() ? s[k] : v]))];
  }));
}

let actuels = DEFAUTS_TEXTES;
/** Textes de la page en cours de rendu (le rendu est synchrone : appelé juste avant). */
export function definirTextes(reglage) { actuels = reglage ? fusionner(reglage) : DEFAUTS_TEXTES; }

const remplacer = (s, v, f) => s.replace(/\{([a-z]+)\}/g, (m, k) => (v && Object.hasOwn(v, k) ? f(String(v[k])) : m));
/** Texte brut (titres, attributs : l'appelant échappe), *…* retiré. */
export function tt(chemin, v) {
  const [g, k] = chemin.split('.');
  const s = (actuels[g] && actuels[g][k]) ?? DEFAUTS_TEXTES[g]?.[k] ?? chemin;
  return remplacer(s.replace(/\*([^*]+)\*/g, '$1'), v, x => x);
}
/** Texte HTML prêt à insérer : échappé, *mot* → <em>mot</em>, valeurs échappées. */
export function th(chemin, v) {
  const [g, k] = chemin.split('.');
  const s = (actuels[g] && actuels[g][k]) ?? DEFAUTS_TEXTES[g]?.[k] ?? chemin;
  return remplacer(echappe(s).replace(/\*([^*]+)\*/g, '<em>$1</em>'), v, echappe);
}

/** Groupes de textes lus par chaque script du site. commun (socle) et panier (chargé à la demande partout) vont sur toutes les pages. */
const GROUPES_SCRIPTS = {
  '/assets/festival/passes.js': ['passes'], '/assets/accueil/accueil.js': ['accueil'], '/assets/site/paliers.js': ['evenement', 'partage'],
  '/assets/site/voyage.js': ['voyage', 'formulaires'], '/assets/site/commande.js': ['commande'], '/assets/site/carte-story.js': [], '/assets/site/sejour.js': ['reservation'],
  '/assets/site/billets-soiree.js': ['evenement'], '/assets/site/landing-soiree.js': ['evenement'], '/assets/festival/programme.js': ['festival', 'evenement', 'liste'], '/assets/festival/liste.js': ['liste'], '/assets/festival/avis.js': ['avis'], '/assets/site/groupe.js': ['groupe'], '/assets/site/formulaire.js': ['formulaires'], '/assets/festival/notif.js': ['formulaires'],
};
/** Groupes de textes utiles à une page, d'après les scripts qu'elle cite. */
export function groupesDeLaPage(html) {
  const g = new Set(['commun', 'panier']);
  for (const [src, gs] of Object.entries(GROUPES_SCRIPTS)) if (html.includes(`src="${src}`)) gs.forEach(x => g.add(x));
  return g;
}

/** Textes utilisés par les scripts de la page, en JSON sûr dans un <script type="application/json"> ; sans `groupes` : tous. */
export function textesClient(groupes = null) {
  const o = Object.fromEntries(CLIENT.filter(([g]) => !groupes || groupes.has(g)).map(([g, k]) => [`${g}.${k}`, actuels[g][k]]));
  return `<script type="application/json" id="mk-textes">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
}

/** Compte à rebours des pages (chiffres remplis par le script) ; avant = clé du texte qui suit. */
export const compte = (avant, sec) => `<span class="fs-u"><span><b data-u="d">0</b><small>${th('partage.jours')}</small></span><span><b data-u="h">0</b><small>${th('partage.heures')}</small></span><span><b data-u="m">0</b><small>${th('partage.minutes')}</small></span>${sec ? `<span><b data-u="s">0</b><small>${th('partage.secondes')}</small></span>` : ''}</span>${avant ? `<span class="fs-cl">${th(avant)}</span>` : ''}`;
