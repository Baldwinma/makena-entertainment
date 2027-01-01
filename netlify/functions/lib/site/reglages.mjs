// Réglages du site modifiables dans l'admin : un document app_settings « site:… » par réglage, son schéma
// (même format que les pages, d'où le formulaire généré) et ses valeurs par défaut (celles du code).
import trips from '../trips.js';
import mails from '../emails-site.js';
import { THEMES } from '../affiche-mail.js';
import amb from '../ambassadeurs-site.js';
import * as textes from './textes.mjs';
import promo from '../codes-promo.js';
import fp from '../paiement-fois.js';
import fins from '../fin-releases.js';
import devises from '../paiement-devise.js';
import inv from '../invitations.js';
import fenetre from '../fenetre-paiement.js';

const L = (fr, en) => ({ fr, en });
const T = (cle, fr, en, o = {}) => ({ cle, type: 'texte', libelle: L(fr, en), ...o });
const TL = (cle, fr, en, o = {}) => ({ cle, type: 'texte_long', libelle: L(fr, en), ...o });
const N = (cle, fr, en, o = {}) => ({ cle, type: 'nombre', libelle: L(fr, en), ...o });
const B = (cle, fr, en, o = {}) => ({ cle, type: 'booleen', libelle: L(fr, en), ...o });
const PAGE = '^/?[a-z0-9][a-z0-9/._-]{0,119}$';
const FIGE = L('Ne plus le changer après la première réservation.', 'Never change it after the first booking.');

const SCHEMA_SEJOURS = [{
  cle: 'sejours', type: 'liste', unique: 'code', libelle: L('Séjours réservables en ligne', 'Trips booked online'),
  aide: L('Prix, acompte, chambres et textes des e-mails de chaque séjour. La page de réservation et le paiement lisent ces valeurs.', 'Prices, deposit, rooms and email texts of each trip. The booking page and checkout read these values.'),
  champs: [
    T('code', 'Code du séjour', 'Trip code', { requis: true, max: 12, motif: '^[A-Z0-9]{2,12}$', aide: L('Majuscules et chiffres, ex. PC2026. Début des références de réservation. ' + FIGE.fr, 'Capitals and digits, e.g. PC2026. Start of booking references. ' + FIGE.en) }),
    T('nom', 'Nom du séjour (e-mails)', 'Trip name (emails)', { requis: true, max: 120 }),
    T('produit', 'Nom du produit chez Stripe', 'Product name in Stripe', { requis: true, max: 120 }),
    T('destination', 'Destination', 'Destination', { max: 120 }),
    T('hebergement', 'Hébergement', 'Accommodation', { max: 120 }),
    T('dates', 'Dates affichées', 'Dates shown', { max: 80 }),
    T('fin', 'Dernier jour du séjour (AAAA-MM-JJ)', 'Last day of the trip (YYYY-MM-DD)', { max: 10, motif: '^\\d{4}-\\d{2}-\\d{2}$', aide: L('Après ce jour, le séjour n’est plus réservable en ligne. Vide : toujours réservable.', 'After this day the trip can no longer be booked online. Empty: always bookable.') }),
    N('acompte', 'Acompte par personne ($)', 'Deposit per person ($)', { requis: true, aide: L('Non remboursable. Les frais de carte s’ajoutent au paiement.', 'Non-refundable. Card fees are added at checkout.') }),
    T('page_retour', 'Page de réservation (adresse sans le domaine)', 'Booking page (address without the domain)', { max: 120, motif: PAGE, aide: L('Ex. afriskii-snow-escape. Le client y revient après le paiement.', 'E.g. afriskii-snow-escape. The customer comes back here after paying.') }),
    B('colocation', 'Colocation proposée (une personne seule dans une chambre partagée)', 'Roommate matching offered (one person in a shared room)'),
    B('nombre_choisi', 'Le client choisit le nombre de personnes', 'Customer picks the number of people'),
    N('personnes_max', 'Personnes maximum par réservation', 'Maximum people per booking', { defaut: 4 }),
    { cle: 'chambres', type: 'liste', requis: true, unique: 'id', libelle: L('Chambres', 'Rooms'), champs: [
      T('id', 'Code de la chambre', 'Room code', { requis: true, max: 30, motif: '^[a-z0-9_]{1,30}$', aide: L('Minuscules, ex. double. Repris dans la page de réservation. ' + FIGE.fr, 'Lowercase, e.g. double. Used on the booking page. ' + FIGE.en) }),
      T('libelle', 'Nom au paiement', 'Name at checkout', { requis: true, max: 120 }),
      T('libelle_email', 'Nom dans les e-mails (vide : le même)', 'Name in emails (empty: the same)', { max: 120 }),
      T('libelle_colocation', 'Nom en colocation (e-mails)', 'Name when roommate matching (emails)', { max: 120 }),
      N('personnes', 'Personnes par chambre (vide : au choix)', 'People per room (empty: customer picks)'),
      N('prix', 'Prix par personne ($)', 'Price per person ($)', { requis: true }),
    ] },
    T('solde_limite', 'Solde à payer avant le (AAAA-MM-JJ)', 'Balance due by (YYYY-MM-DD)', { max: 10, motif: '^\\d{4}-\\d{2}-\\d{2}$', aide: L('Sert au rappel automatique du solde. Vide : aucun rappel.', 'Used by the automatic balance reminder. Empty: no reminder.') }),
    T('solde_produit', 'Nom du produit du solde chez Stripe', 'Balance product name in Stripe', { max: 160, aide: L('{room} est remplacé par le nom de la chambre.', '{room} is replaced by the room name.') }),
    T('solde_page', 'Page après paiement du solde', 'Page after the balance is paid', { max: 120, motif: PAGE }),
    { cle: 'whatsapp', type: 'lien', libelle: L('Lien du groupe WhatsApp (vide : aucun)', 'WhatsApp group link (empty: none)') },
    TL('whatsapp_confirmation', 'E-mail d’acompte : texte du groupe', 'Deposit email: group text', { max: 1000 }),
    TL('whatsapp_colocation', 'E-mail de colocation : texte du groupe', 'Roommate email: group text', { max: 1000 }),
    TL('whatsapp_solde', 'E-mail de solde : texte du groupe', 'Balance email: group text', { max: 1000 }),
    T('fin_texte', 'Phrase de fin des e-mails', 'Closing line of the emails', { max: 120 }),
    T('fin_emoji', 'Emoji de fin', 'Closing emoji', { max: 8 }),
  ],
}];

const MAIL = '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$';
const AIDE_MOTS = (fr, en) => L('Mots remplacés à l’envoi : ' + fr + '. **texte** : en gras.', 'Words replaced when sending: ' + en + '. **text**: bold.');
const groupeMail = (cle, fr, en, mots, champs) => ({ cle, type: 'groupe', libelle: L(fr, en), aide: AIDE_MOTS(mots, mots), champs });
const SUJET = T('sujet', 'Sujet', 'Subject', { requis: true, max: 200 });
const TITRE = T('titre', 'Titre', 'Heading', { max: 160 });
const INTRO = TL('intro', 'Texte principal', 'Main text', { max: 1500 });

const THEME = { cle: 'theme', type: 'choix', requis: true, defaut: 'auto', valeurs: ['auto', ...Object.keys(THEMES)],
  couleurs: Object.fromEntries(Object.entries(THEMES).map(([k, { papier, encre, bande, surBande, accent, surAccent }]) => [k, { papier, encre, bande, surBande, accent, surAccent }])), libelle: L('Couleurs', 'Colors'),
  aide: L('auto : selon la page (All White en blanc, All Black en noir, Boat Party en océan, le reste en nuit).', 'auto: follows the page (All White in white, All Black in black, Boat Party in ocean, the rest in night).') };
const BOUTON = T('bouton', 'Bouton', 'Button', { max: 60 });
/* la photo vient de la page de la soirée : rien à charger ici */
const PHOTO = B('photo', 'Montrer la photo de la soirée', 'Show the party photo', { aide: L('Prise sur la page de la soirée. Changez-la là-bas, l’e-mail suit.', 'Taken from the party page. Change it there and the email follows.') });
const CONSEILS = [B('conseils_voir', 'Montrer la petite liste', 'Show the short list'), T('conseils_titre', 'Titre de la liste', 'List heading', { max: 60 }), TL('conseils', 'La liste (une ligne par point)', 'The list (one line per point)', { max: 400 })];
const ETIQUETTE = T('etiquette', 'Pastille au-dessus du titre', 'Tag above the heading', { max: 40 });
const RAISON = T('pied', 'Raison de l’envoi (bas de l’e-mail)', 'Why they get it (bottom of the email)', { max: 200 });
const HEURE = N('heure', 'Pas avant (heure de Paris, 0 à 21)', 'Not before (Paris time, 0 to 21)');
const ALLUMER = L('S’allume dans Ventes › Clients › Inscrits › Envois automatiques, après un essai.', 'Turned on in Sales › Customers › Sign-ups › Automatic emails, after a test.');

const SCHEMA_EMAILS = [
  T('contact', 'Adresse de contact affichée', 'Contact address shown', { requis: true, max: 120, motif: MAIL, aide: L('Remplace {contact} dans les e-mails.', 'Replaces {contact} in emails.') }),
  T('pied', 'Pied des e-mails de voyage', 'Footer of the trip emails', { max: 200 }),
  groupeMail('billet', 'Billet (une soirée)', 'Ticket (one party)', '{event}, {name}, {contact}', [PHOTO, SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 }), T('aide', 'Aide sous le QR code', 'Help under the QR code', { max: 300 })]),
  groupeMail('pass', 'Pass (plusieurs soirées)', 'Pass (several parties)', '{name}, {count}, {contact}', [PHOTO, SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 }), T('fin', 'Dernière ligne', 'Last line', { max: 300 })]),
  groupeMail('acompte', 'Séjour : acompte payé', 'Trip: deposit paid', '{trip}, {ref}, {name}', [SUJET, TITRE, INTRO]),
  groupeMail('colocation', 'Séjour : acompte en colocation', 'Trip: deposit with roommate matching', '{trip}, {ref}, {name}', [SUJET, TITRE, INTRO]),
  groupeMail('relance', 'Séjour : réservation non terminée', 'Trip: unfinished booking', '{name}, {trip}', [SUJET, TITRE, INTRO, T('urgence', 'Encadré « attention »', '“Heads up” box', { max: 300 }), T('bouton', 'Bouton', 'Button', { max: 60 }),
    N('heures', 'Envoi automatique : heures après la réservation (2 à 120)', 'Automatic sending: hours after the booking (2 to 120)', { aide: ALLUMER }), HEURE]),
  groupeMail('solde', 'Séjour : solde payé', 'Trip: balance paid', '{trip}, {ref}, {name}', [SUJET, TITRE, INTRO]),
  groupeMail('annonce', 'Annonce « réservations ouvertes » (liste d’intérêt)', '“Bookings are open” announcement (interest list)', '{name}', [
    THEME, SUJET, T('etiquette', 'Petit texte au-dessus du titre', 'Small line above the heading', { max: 80 }), TITRE, INTRO,
    T('bouton', 'Bouton principal', 'Main button', { max: 60 }), T('lien', 'Lien du bouton (/page ou https://)', 'Button link (/page or https://)', { max: 300 }),
    T('programme_titre', 'Titre du programme', 'Programme heading', { max: 60 }),
    { cle: 'programme', type: 'liste', libelle: L('Programme', 'Programme'), champs: [T('jour', 'Jour', 'Day', { requis: true, max: 12 }), T('titre', 'Titre', 'Title', { requis: true, max: 120 }), T('texte', 'Détail', 'Detail', { max: 300 })] },
    T('prix_titre', 'Titre des prix', 'Prices heading', { max: 60 }),
    { cle: 'prix', type: 'liste', libelle: L('Prix', 'Prices'), champs: [T('nom', 'Chambre', 'Room', { requis: true, max: 80 }), T('note', 'Mention', 'Note', { max: 40 }), T('prix', 'Prix affiché', 'Price shown', { requis: true, max: 20 })] },
    T('prix_note', 'Note sous les prix', 'Line under the prices', { max: 300 }),
    T('inclus_titre', 'Titre « inclus »', '“Included” heading', { max: 60 }), TL('inclus', 'Inclus (un élément par ligne)', 'Included (one item per line)', { max: 1500 }),
    T('second_bouton', 'Second bouton', 'Second button', { max: 60 }), T('second_lien', 'Lien du second bouton', 'Second button link', { max: 300 }),
    T('whatsapp_bouton', 'Bouton WhatsApp', 'WhatsApp button', { max: 60 }), { cle: 'whatsapp', type: 'lien', libelle: L('Lien WhatsApp', 'WhatsApp link') },
    T('pied', 'Raison de l’envoi (bas de l’e-mail)', 'Why they get it (bottom of the email)', { max: 200 }),
  ]),
  groupeMail('panier', 'Panier abandonné (relance)', 'Abandoned cart (reminder)', '{name}, {contact}', [B('actif', 'Envoyer cet e-mail', 'Send this email'), THEME, SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 }), T('pied', 'Raison de l’envoi (bas de l’e-mail)', 'Why they get it (bottom of the email)', { max: 200 })]),
  groupeMail('groupe_orga', 'Paiement groupé : organisateur', 'Group payment: organizer', '{name}, {event}, {amount}, {deadline}, {count}', [PHOTO, SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 })]),
  groupeMail('attente', 'Liste d’attente : une place est revenue', 'Waitlist: a spot is back', '{event}', [B('actif', 'Envoyer cet e-mail', 'Send this email'), THEME, SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 })]),
  ...[['ouverture', 'Get notified : les ventes ouvrent (automatique)', 'Get notified: tickets are on sale (automatic)'], ['ouverture_sejour', 'Get notified : un séjour ouvre (automatique)', 'Get notified: a trip opens (automatic)']].map(([cle, fr, en]) => groupeMail(cle, fr, en, '{city}, {dates}, {name}, {contact}', [
    B('actif', 'Envoyer cet e-mail', 'Send this email'), THEME,
    N('heure', 'Pas avant (heure de Paris, 0 à 23)', 'Not before (Paris time, 0 to 23)', { aide: L('Un seul e-mail par inscrit, dans l’heure qui suit l’ouverture des ventes de la page. Ouverture la nuit : l’e-mail attend cette heure.', 'One email per sign-up, within an hour of the page going on sale. If it opens at night, the email waits for this hour.') }),
    SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 }), T('pied', 'Raison de l’envoi (bas de l’e-mail)', 'Why they get it (bottom of the email)', { max: 200 })])),
  groupeMail('ouverture_rappel', 'Get notified : un seul rappel (automatique)', 'Get notified: one reminder (automatic)', '{city}, {dates}, {name}, {contact}', [
    B('actif', 'Envoyer cet e-mail', 'Send this email'), THEME,
    N('jours', 'Jours après l’e-mail d’ouverture (1 à 30)', 'Days after the opening email (1 to 30)', { aide: L('Un seul rappel par inscrit, seulement s’il n’a rien acheté depuis son inscription. Il part si la page vend encore.', 'One reminder per sign-up, only if they bought nothing since signing up. It goes out if the page is still selling.') }),
    N('heure', 'Pas avant (heure de Paris, 0 à 23)', 'Not before (Paris time, 0 to 23)'),
    SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 }), T('pied', 'Raison de l’envoi (bas de l’e-mail)', 'Why they get it (bottom of the email)', { max: 200 })]),
  ...[['ouverture', 'Annonce : ventes ouvertes', 'Announcement: on sale'], ['release', 'Annonce : nouvelle release', 'Announcement: new release'], ['derniere', 'Annonce : dernière chance', 'Announcement: last call'], ['voyage', 'Annonce : group trip', 'Announcement: group trip'], ['libre', 'Annonce : message libre', 'Announcement: free message']]
    .map(([k, fr, en]) => groupeMail('camp_' + k, fr, en, '{name}, {city}, {dates}, {contact}', [THEME, T('etiquette', 'Pastille au-dessus du titre', 'Tag above the heading', { max: 40 }), SUJET, TITRE, INTRO, BOUTON])),
  groupeMail('auto_release', 'Automatique : nouvelle release', 'Automatic: new release', '{name}, {city}, {dates}, {release}, {contact}', [THEME, HEURE, ETIQUETTE, SUJET, TITRE, INTRO, BOUTON, RAISON]),
  groupeMail('auto_derniere', 'Automatique : dernière chance', 'Automatic: last call', '{name}, {city}, {dates}, {contact}', [THEME,
    N('jours', 'Jours avant le début (1 à 60)', 'Days before it starts (1 to 60)', { aide: ALLUMER }), HEURE, ETIQUETTE, SUJET, TITRE, INTRO, BOUTON, RAISON]),
  groupeMail('auto_solde', 'Séjour : solde à payer (automatique)', 'Trip: balance due (automatic)', '{name}, {trip}, {amount}, {date}, {ref}, {contact}', [THEME,
    N('jours', 'Premier rappel : jours avant la date limite (1 à 90)', 'First reminder: days before the due date (1 to 90)', { aide: ALLUMER }), N('jours2', 'Second rappel : jours avant (0 à 89)', 'Second reminder: days before (0 to 89)'), HEURE, SUJET, TITRE, INTRO, BOUTON, T('pied', 'Bas de l’e-mail', 'Bottom of the email', { max: 200 })]),
  N('auto_pause', 'Annonces automatiques : jours minimum entre deux e-mails à la même personne (1 à 30)', 'Automatic announcements: minimum days between two emails to the same person (1 to 30)'),
  T('camp_pied', 'Annonces : raison de l’envoi (bas de l’e-mail)', 'Announcements: why they get it (bottom of the email)', { max: 200 }),
  groupeMail('groupe_invite', 'Paiement groupé : invitation d’un ami', 'Group payment: friend invite', '{name}, {organizer}, {event}, {amount}, {deadline}', [PHOTO, SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 })]),
  groupeMail('groupe_rappel', 'Paiement groupé : rappel 24 h avant', 'Group payment: reminder 24 h before', '{name}, {organizer}, {event}, {amount}, {deadline}', [B('actif', 'Envoyer cet e-mail', 'Send this email'), PHOTO, SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 })]),
  groupeMail('groupe_fin', 'Paiement groupé : bilan à l’organisateur', 'Group payment: final list to organizer', '{name}, {event}, {paid}, {count}', [PHOTO, SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 })]),
  groupeMail('groupe_retire', 'Paiement groupé : ami retiré par l’organisateur', 'Group payment: friend removed by organizer', '{name}, {organizer}, {event}', [SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 })]),
  groupeMail('groupe_annule', 'Paiement groupé : groupe annulé', 'Group payment: group cancelled', '{name}, {organizer}, {event}', [SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 })]),
  groupeMail('ambassadeur','Ambassadeur approuvé (bienvenue)', 'Ambassador approved (welcome)', '{name}, {code}, {percent}, {contact}', [SUJET, TITRE, INTRO, T('code_titre', 'Titre au-dessus du code', 'Heading above the code', { max: 60 }), T('fin', 'Dernière ligne', 'Last line', { max: 300 })]),
  groupeMail('fp_confirmation', 'Paiement en plusieurs fois : échéancier', 'Pay in installments: schedule', '{event}, {name}, {amount}', [SUJET, TITRE, INTRO]),
  groupeMail('fp_rappel', 'Paiement en plusieurs fois : rappel 3 jours avant', 'Pay in installments: reminder 3 days before', '{event}, {name}, {amount}, {date}, {n}, {count}', [B('actif', 'Envoyer cet e-mail', 'Send this email'), SUJET, TITRE, INTRO]),
  groupeMail('fp_recu', 'Paiement en plusieurs fois : paiement reçu', 'Pay in installments: payment received', '{event}, {name}, {amount}, {n}, {count}', [SUJET, TITRE, INTRO]),
  groupeMail('fp_echec', 'Paiement en plusieurs fois : carte refusée', 'Pay in installments: card declined', '{event}, {name}, {amount}, {retry}', [SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 })]),
  groupeMail('fp_annulation', 'Paiement en plusieurs fois : billets annulés', 'Pay in installments: tickets cancelled', '{event}, {name}, {contact}', [SUJET, TITRE, INTRO]),
  groupeMail('retrouver', 'Find my tickets : liens vers les billets', 'Find my tickets: links to the tickets', '{count}, {contact}', [PHOTO, SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 }), T('fin', 'Dernière ligne', 'Last line', { max: 300 })]),
  groupeMail('invitation_cadeau', 'Lien d’invitation : soirée offerte gagnée', 'Invite link: free night earned', '{name}, {code}, {count}, {free}, {nights}, {until}, {contact}', [SUJET, TITRE, INTRO, T('code_titre', 'Titre au-dessus du code', 'Heading above the code', { max: 60 }), T('validite', 'Date limite (si le code a une durée de validité)', 'Deadline (when the code has a validity period)', { max: 200 }), T('bouton', 'Bouton', 'Button', { max: 60 }), T('ambassadeur', 'Lien « devenir ambassadeur » (si proposé)', '“Become an ambassador” link (when offered)', { max: 120 }), T('fin', 'Dernière ligne', 'Last line', { max: 300 })]),
  groupeMail('invitation_progres', 'Lien d’invitation : un ami a réservé (progrès)', 'Invite link: a friend booked (progress)', '{name}, {done}, {count}, {left}, {free}, {nights}, {contact}', [SUJET, TITRE, INTRO, T('bouton', 'Bouton (lien à repartager)', 'Button (link to share again)', { max: 60 }), T('fin', 'Dernière ligne', 'Last line', { max: 300 })]),
  groupeMail('soiree_veille', 'Soirée : rappel la veille (automatique)', 'Party: reminder the day before (automatic)', '{event}, {name}, {date}, {time}, {venue}', [B('actif', 'Envoyer cet e-mail', 'Send this email'), PHOTO, SUJET, TITRE, INTRO, ...CONSEILS, T('bouton', 'Bouton', 'Button', { max: 60 })]),
  groupeMail('soiree_jour', 'Soirée : le jour J (automatique)', 'Party: on the day (automatic)', '{event}, {name}, {date}, {time}, {venue}', [B('actif', 'Envoyer cet e-mail', 'Send this email'), PHOTO, SUJET, TITRE, INTRO, ...CONSEILS, T('bouton', 'Bouton', 'Button', { max: 60 })]),
  groupeMail('soiree_lendemain', 'Soirée : le lendemain, demande d’avis (automatique)', 'Party: the day after, review request (automatic)', '{event}, {name}', [B('actif', 'Envoyer cet e-mail', 'Send this email'), PHOTO, SUJET, TITRE, INTRO, T('bouton', 'Bouton', 'Button', { max: 60 }),
    N('seuil_avis', 'Avis publiés tout seuls à partir de (étoiles, 1 à 5)', 'Reviews published automatically from (stars, 1 to 5)', { aide: L('En dessous, l’avis attend votre accord dans Avis.', 'Below that, the review waits for your approval in Reviews.') }),
    TL('mots_interdits', 'Mots interdits (séparés par des virgules)', 'Banned words (comma separated)', { max: 2000, aide: L('Un avis qui contient un de ces mots, ou un lien, attend votre accord dans Avis, même avec 5 étoiles.', 'A review with one of these words, or a link, waits for your approval in Reviews, even with 5 stars.') })]),
  { cle: 'candidature', type: 'groupe', libelle: L('Candidatures d’ambassadeurs', 'Ambassador applications'), champs: [
    T('destinataire', 'Adresse qui reçoit les candidatures', 'Address that receives applications', { requis: true, max: 120, motif: MAIL })] },
  { cle: 'messages', type: 'groupe', libelle: L('Messages de la page Contact', 'Contact page messages'), champs: [
    T('destinataire', 'Adresse qui reçoit les messages (jamais affichée sur le site)', 'Address that receives messages (never shown on the site)', { requis: true, max: 120, motif: MAIL })] },
  { cle: 'surveillance', type: 'groupe', libelle: L('Alerte en cas de panne', 'Alert when something breaks'), champs: [
    B('actif', 'M’écrire si une page, un paiement ou un billet a un problème', 'Email me if a page, a payment or a ticket has a problem')] },
  { cle: 'notifications', type: 'liste', unique: 'email', libelle: L('Adresses à prévenir', 'Addresses to notify'), champs: [
    T('email', 'Adresse e-mail', 'Email address', { requis: true, max: 120, motif: MAIL }),
    B('ventes', 'Ventes', 'Sales', { defaut: true, aide: L('Un e-mail à chaque billet, pass ou séjour payé.', 'One email for each ticket, pass or trip paid.') }),
    B('problemes', 'Problèmes du site', 'Site problems', { defaut: true, aide: L('Une page, un paiement ou un billet ne marche plus.', 'A page, a payment or a ticket stops working.') }),
    B('messages', 'Messages de la page Contact', 'Contact page messages'),
    B('candidatures', 'Candidatures d’ambassadeurs', 'Ambassador applications')] },
];

const SCHEMA_AMBASSADEURS = [
  N('pourcentage', 'Remise des codes promo (%)', 'Discount of the codes (%)', { requis: true, aide: L('Entre 1 et 50 %. Utilisée pour les codes créés à l’approbation (coupon Stripe « makena-ambassador-<remise> », créé s’il manque).', 'Between 1 and 50%. Used for the codes created on approval (Stripe coupon “makena-ambassador-<discount>”, created if missing).') }),
  T('coupon', 'Coupon Stripe existant (facultatif)', 'Existing Stripe coupon (optional)', { max: 80, motif: '^[A-Za-z0-9_-]{1,80}$', aide: L('Identifiant d’un coupon déjà créé dans Stripe : il remplace la remise ci-dessus.', 'Id of a coupon already created in Stripe: it replaces the discount above.') }),
  N('commission_scout', 'Commission Scout (% des ventes)', 'Scout commission (% of sales)', { requis: true }),
  N('commission_elite', 'Commission Elite (% des ventes)', 'Elite commission (% of sales)', { requis: true }),
  N('seuil_elite', 'Billets vendus pour passer Elite', 'Tickets sold to become Elite', { requis: true }),
];
const bornes = (c, regles) => regles.flatMap(([cle, min, max]) => (typeof c[cle] === 'number' && (c[cle] < min || c[cle] > max)
  ? [{ champ: cle, code: 'bornes', message: L(`entre ${min} et ${max}`, `between ${min} and ${max}`) }] : []));

/** Refus métier d'un séjour (prix sous l'acompte, nombre de personnes…), en plus du schéma. */
function erreursSejours(c) {
  return (c.sejours || []).flatMap((s, i) => (trips.convertir(s) ? [] : [{ champ: `sejours[${i}].chambres`, code: 'sejour',
    message: L('prix par personne supérieur à l’acompte, personnes de 1 à 10', 'price per person above the deposit, 1 to 10 people') }]));
}

/* Codes promo (écran « Codes promo », propriétaire) : le formulaire est propre à l'écran, ce schéma valide ce qui est enregistré. */
const ID = { cle: 'id', type: 'texte', requis: true, max: 120, motif: '^[A-Za-z0-9_-]{1,120}$', libelle: L('Identifiant', 'Id') };
const SCHEMA_CODES_PROMO = [{ cle: 'codes', type: 'liste', unique: 'code', libelle: L('Codes promo', 'Promo codes'), champs: [
  T('code', 'Code', 'Code', { requis: true, max: 30, motif: promo.FORMAT.source }),
  B('actif', 'Actif', 'Active'),
  { cle: 'type', type: 'choix', requis: true, valeurs: ['pourcentage', 'montant'], libelle: L('Type de remise', 'Discount type') },
  N('valeur', 'Remise', 'Discount', { requis: true }),
  { cle: 'portee', type: 'choix', requis: true, valeurs: ['tout', 'destinations', 'billets'], libelle: L('Billets concernés', 'Tickets covered') },
  B('pass', 'Pass compris', 'Passes included'),
  { cle: 'destinations', type: 'liste', libelle: L('Destinations', 'Destinations'), champs: [ID] },
  { cle: 'billets', type: 'liste', libelle: L('Billets', 'Tickets'), champs: [ID] },
  { cle: 'fin', type: 'date', libelle: L('Dernier jour', 'Last day') },
  N('max', 'Utilisations maximum', 'Maximum uses'),
  T('note', 'Note interne', 'Internal note', { max: 200 }),
] }];

function erreursCodes(c) {
  const e = (i, champ, fr, en) => ({ champ: `codes[${i}].${champ}`, code: 'code_promo', message: L(fr, en) });
  return (c.codes || []).flatMap((x, i) => [
    ...(x.type === 'pourcentage' && !(x.valeur >= 1 && x.valeur <= promo.REMISE_MAX) ? [e(i, 'valeur', `entre 1 et ${promo.REMISE_MAX} %`, `between 1 and ${promo.REMISE_MAX}%`)] : []),
    ...(x.type === 'montant' && !(x.valeur > 0 && x.valeur <= 10000) ? [e(i, 'valeur', 'montant entre 0,01 et 10 000', 'amount between 0.01 and 10,000')] : []),
    ...(x.portee === 'destinations' && !(x.destinations || []).length ? [e(i, 'destinations', 'choisissez au moins une destination', 'pick at least one destination')] : []),
    ...(x.portee === 'billets' && !(x.billets || []).length ? [e(i, 'billets', 'choisissez au moins un billet', 'pick at least one ticket')] : []),
    ...(x.max != null && !(Number.isInteger(x.max) && x.max >= 1) ? [e(i, 'max', 'nombre entier, 1 ou plus', 'whole number, 1 or more')] : []),
  ]);
}

/* Paiement en plusieurs fois (panneau des billets, écran Billets et prix) : une règle par billet. */
const SCHEMA_PAIEMENT_FOIS = [{ cle: 'regles', type: 'liste', unique: 'billet', libelle: L('Paiement en plusieurs fois', 'Pay in installments'), champs: [
  { ...ID, cle: 'billet', libelle: L('Billet', 'Ticket') },
  B('actif', 'Proposé', 'Offered'),
  N('fois', 'Nombre de fois', 'Number of payments', { requis: true }),
  { cle: 'acompte_type', type: 'choix', requis: true, valeurs: ['montant', 'pourcentage'], libelle: L('Premier paiement', 'First payment') },
  N('acompte', 'Montant du premier paiement', 'First payment amount', { requis: true }),
  { cle: 'rythme', type: 'choix', requis: true, valeurs: fp.RYTHMES, libelle: L('Rythme', 'Schedule') },
  N('jours_avant', 'Dernier paiement (jours avant la soirée)', 'Last payment (days before the party)', { requis: true }),
  N('relances', 'Nouveaux essais si refus', 'Retries if declined', { requis: true }),
  N('min', 'À partir de (par commande)', 'From (per order)'),
  { cle: 'emails', type: 'groupe', libelle: L('E-mails à l’acheteur', 'Buyer emails'), champs: fp.EMAILS.map(k => B(k, k, k)) },
] }];

function erreursPaiementFois(c) {
  const e = (i, champ, fr, en) => ({ champ: `regles[${i}].${champ}`, code: 'paiement_fois', message: L(fr, en) });
  return (c.regles || []).flatMap((x, i) => [
    ...(!(Number.isInteger(x.fois) && x.fois >= fp.FOIS_MIN && x.fois <= fp.FOIS_MAX) ? [e(i, 'fois', `de ${fp.FOIS_MIN} à ${fp.FOIS_MAX} fois`, `${fp.FOIS_MIN} to ${fp.FOIS_MAX} payments`)] : []),
    ...(x.acompte_type === 'pourcentage' && !(x.acompte >= 1 && x.acompte <= fp.POURCENT_MAX) ? [e(i, 'acompte', `entre 1 et ${fp.POURCENT_MAX} %`, `between 1 and ${fp.POURCENT_MAX}%`)] : []),
    ...(x.acompte_type === 'montant' && !(x.acompte > 0 && x.acompte <= 100000) ? [e(i, 'acompte', 'montant supérieur à 0', 'amount above 0')] : []),
    ...(!(Number.isInteger(x.jours_avant) && x.jours_avant >= 0 && x.jours_avant <= 365) ? [e(i, 'jours_avant', 'de 0 à 365 jours', '0 to 365 days')] : []),
    ...(!(Number.isInteger(x.relances) && x.relances >= 0 && x.relances <= 5) ? [e(i, 'relances', 'de 0 à 5', '0 to 5')] : []),
    ...(x.min != null && !(x.min >= 0) ? [e(i, 'min', '0 ou plus', '0 or more')] : []),
  ]);
}

/* Devise du paiement (écran Billetterie) : dollars ou non pour les acheteurs aux États-Unis, par destination. */
const SCHEMA_PAIEMENT_DEVISES = [{ cle: 'regles', type: 'liste', unique: 'destination', libelle: L('Devise du paiement', 'Payment currency'), champs: [
  { ...ID, cle: 'destination', libelle: L('Destination', 'Destination') },
  B('actif', 'Dollars pour les acheteurs aux États-Unis', 'Dollars for buyers in the United States'),
  N('marge', 'Marge sur le taux du jour (%)', 'Margin on the daily rate (%)'),
  { cle: 'billets', type: 'cases', source: 'soirees', libelle: L('Billets', 'Tickets') },
] }];
const erreursPaiementDevises = c => (c.regles || []).flatMap((x, i) => (x.marge != null && !(x.marge >= 0 && x.marge <= devises.MARGE_MAX)
  ? [{ champ: `regles[${i}].marge`, code: 'paiement_devises', message: L(`entre 0 et ${devises.MARGE_MAX} %`, `between 0 and ${devises.MARGE_MAX}%`) }] : []));

/* Date limite des releases (écran Billetterie) : date commune par destination et par release, et réglage propre à un billet. */
const RELEASE = { max: 80, requis: true };
const SCHEMA_FIN_RELEASES = [
  { cle: 'communs', type: 'liste', libelle: L('Dates communes', 'Shared dates'), champs: [
    { ...ID, cle: 'destination', libelle: L('Destination', 'Destination') }, T('release', 'Release', 'Release', RELEASE), B('actif', 'Active', 'On'),
    { cle: 'date', type: 'date', libelle: L('Dernier jour', 'Last day') }, { cle: 'billets', type: 'cases', source: 'soirees', libelle: L('Billets', 'Tickets') }, { cle: 'paliers', type: 'cases', source: 'soirees', libelle: L('Releases', 'Releases') }] },
  { cle: 'propres', type: 'liste', libelle: L('Dates propres à un billet', 'Dates of one ticket'), champs: [
    { ...ID, cle: 'billet', libelle: L('Billet', 'Ticket') }, { ...ID, cle: 'palier', libelle: L('Release', 'Release') },
    { cle: 'mode', type: 'choix', requis: true, valeurs: fins.MODES, libelle: L('Réglage', 'Setting') }, { cle: 'date', type: 'date', libelle: L('Dernier jour', 'Last day') }] },
];
function erreursFinReleases(c) {
  const e = (champ, fr, en) => ({ champ, code: 'fin_releases', message: L(fr, en) });
  const doubles = (l, cle) => l.map((x, i) => (l.findIndex(y => cle(y) === cle(x)) < i ? i : -1)).filter(i => i >= 0);
  const communs = c.communs || [], propres = c.propres || [];
  return [
    ...communs.flatMap((x, i) => (x.actif && !fins.dateOk(x.date) ? [e(`communs[${i}].date`, 'choisissez une date', 'pick a date')] : [])),
    ...propres.flatMap((x, i) => (x.mode === 'date' && !fins.dateOk(x.date) ? [e(`propres[${i}].date`, 'choisissez une date', 'pick a date')] : [])),
    ...doubles(communs, x => `${x.destination}:${String(x.release).trim().toLowerCase()}`).map(i => e(`communs[${i}].release`, 'release en double', 'duplicate release')),
    ...doubles(propres, x => `${x.billet}:${x.palier}`).map(i => e(`propres[${i}].palier`, 'réglage en double', 'duplicate setting')),
  ];
}

/* Lien d'invitation : chaque acheteur a un lien ; N soirées achetées par ses amis avec ce lien = 1 soirée offerte. */
const SCHEMA_INVITATIONS = [
  B('actif', 'Lien d’invitation actif', 'Invite link on', { aide: L('Affiche le lien personnel sur la page de confirmation et compte les soirées achetées avec. Coupé : plus aucun lien affiché ni compté ; les codes déjà gagnés restent valables.', 'Shows the personal link on the confirmation page and counts the nights bought with it. Off: no link shown or counted; codes already earned stay valid.') }),
  B('ambassadeur', 'Proposer de devenir ambassadeur', 'Offer to become an ambassador', { defaut: true, aide: L('Lien vers la page Ambassador sous le lien d’invitation (page de confirmation) et dans l’e-mail du code gagné.', 'Link to the Ambassador page under the invite link (confirmation page) and in the earned-code email.') }),
  B('progres', 'E-mail de progrès à chaque réservation d’un ami', 'Progress email each time a friend books', { defaut: true, aide: L('« 2 sur 4 : encore 2 » avec le lien à repartager, envoyé au propriétaire du lien. Pas envoyé quand la réservation fait gagner le code (l’e-mail du code part à la place). Texte : onglet E-mails.', '“2 of 4: 2 more” with the link to share again, sent to the link owner. Not sent when the booking earns the code (the code email goes instead). Text: Emails tab.') }),
  N('seuil', 'Soirées achetées par les amis pour gagner un code', 'Nights bought by friends to earn a code', { requis: true, aide: L(`De ${inv.SEUIL_MIN} à ${inv.SEUIL_MAX}. Un pass compte pour ses soirées. Le code gagné (FREE-…) est envoyé par e-mail, utilisable une fois.`, `${inv.SEUIL_MIN} to ${inv.SEUIL_MAX}. A pass counts as its nights. The earned code (FREE-…) is emailed, single use.`) }),
  N('offertes', 'Soirées offertes par code gagné', 'Free nights per earned code', { aide: L(`De ${inv.OFFERTES_MIN} à ${inv.OFFERTES_MAX}. Le code offre les entrées les plus chères du panier (jamais un pass). Un code déjà gagné garde sa valeur si vous changez ce nombre.`, `${inv.OFFERTES_MIN} to ${inv.OFFERTES_MAX}. The code covers the most expensive entries in the cart (never a pass). A code already earned keeps its value if you change this number.`) }),
  N('validite_mois', 'Durée de validité du code (mois)', 'Code validity (months)', { aide: L(`De 0 à ${inv.VALIDITE_MAX}. 0 ou vide : le code n’expire pas. La date limite est écrite dans l’e-mail.`, `0 to ${inv.VALIDITE_MAX}. 0 or empty: the code never expires. The deadline is written in the email.`) }),
  { cle: 'portee', type: 'choix', requis: true, valeurs: inv.PORTEES, defaut: 'tout', libelle: L('Soirées où le code est valable', 'Nights where the code works'),
    aide: L('Toutes ; la destination où l’ami a acheté ; des destinations choisies ; ou une ou plusieurs soirées choisies. Un code déjà gagné garde ses soirées si vous changez ce choix.', 'All; the destination where the friend bought; chosen destinations; or one or more chosen nights. A code already earned keeps its nights if you change this.') },
  { cle: 'destinations', type: 'cases', source: 'destinations', si: ['portee', 'destinations'], libelle: L('Destinations choisies', 'Chosen destinations') },
  { cle: 'billets', type: 'cases', source: 'soirees', si: ['portee', 'billets'], libelle: L('Soirées choisies', 'Chosen nights') },
];

/* fenêtre de paiement : ce que le client voit autour du formulaire Stripe */
const SCHEMA_FENETRE = [
  B('couleurs', 'Formulaire aux couleurs du thème', 'Form in the theme colours'),
  B('affiches', 'Affiches des soirées sur le billet', 'Party posters on the ticket'),
  B('liasse', 'Autres billets qui dépassent derrière', 'Other tickets sticking out behind'),
];

export const REGLAGES = {
  sejours: { cle: trips.CLE, schema: SCHEMA_SEJOURS, defauts: () => ({ sejours: structuredClone(trips.DEFAUTS_SEJOURS) }), erreurs: erreursSejours, purge: ['site'] },
  emails: { cle: mails.CLE, schema: SCHEMA_EMAILS, fusionner: v => structuredClone(mails.fusion(mails.DEFAUTS_EMAILS, v)), defauts: () => structuredClone(mails.DEFAUTS_EMAILS),
    erreurs: c => [...bornes(c, [['auto_pause', 1, 30]]), ...Object.entries({ ouverture_rappel: [['jours', 1, 30], ['heure', 0, 23]], relance: [['heures', 2, 120], ['heure', 0, 21]], auto_release: [['heure', 0, 21]], auto_derniere: [['jours', 1, 60], ['heure', 0, 21]], auto_solde: [['jours', 1, 90], ['jours2', 0, 89], ['heure', 0, 21]] })
      .flatMap(([k, r]) => bornes(c[k] || {}, r).map(e => ({ ...e, champ: `${k}.${e.champ}` })))] },
  ambassadeurs: { cle: amb.CLE, schema: SCHEMA_AMBASSADEURS, defauts: () => ({ ...amb.DEFAUTS_AMBASSADEURS }),
    erreurs: c => bornes(c, [['pourcentage', 1, amb.REMISE_MAX], ['commission_scout', 0, 100], ['commission_elite', 0, 100], ['seuil_elite', 1, 100000]]) },
  codes_promo: { cle: promo.CLE, schema: SCHEMA_CODES_PROMO, defauts: () => ({ codes: [] }), erreurs: erreursCodes, usages: promo.PREFIXE_USAGE },
  paiement_fois: { cle: fp.CLE, schema: SCHEMA_PAIEMENT_FOIS, defauts: () => ({ regles: [] }), erreurs: erreursPaiementFois },
  paiement_devises: { cle: devises.CLE, schema: SCHEMA_PAIEMENT_DEVISES, defauts: () => ({ regles: [] }), erreurs: erreursPaiementDevises },
  fin_releases: { cle: fins.CLE, schema: SCHEMA_FIN_RELEASES, defauts: () => ({ communs: [], propres: [] }), erreurs: erreursFinReleases, purge: ['site'] },
  invitations: { cle: inv.CLE, schema: SCHEMA_INVITATIONS, fusionner: true, defauts: () => ({ actif: false, seuil: inv.SEUIL_DEFAUT, offertes: inv.OFFERTES_DEFAUT, validite_mois: 0, portee: 'tout', destinations: [], billets: [], ambassadeur: true, progres: true }),
    erreurs: c => [...bornes(c, [['seuil', inv.SEUIL_MIN, inv.SEUIL_MAX], ['offertes', inv.OFFERTES_MIN, inv.OFFERTES_MAX], ['validite_mois', 0, inv.VALIDITE_MAX]]),
      ...(c.portee === 'destinations' && !(c.destinations || []).length ? [{ champ: 'destinations', code: 'bornes', message: L('choisissez au moins une destination', 'pick at least one destination') }] : []),
      ...(c.portee === 'billets' && !(c.billets || []).length ? [{ champ: 'billets', code: 'bornes', message: L('choisissez au moins une soirée', 'pick at least one night') }] : []),
      ...['seuil', 'offertes', 'validite_mois'].filter(k => (k === 'seuil' || c[k] != null) && !Number.isInteger(c[k])).map(k => ({ champ: k, code: 'bornes', message: L('nombre entier', 'whole number') }))] },
  fenetre_paiement: { cle: fenetre.CLE, schema: SCHEMA_FENETRE, fusionner: true, defauts: () => ({ ...fenetre.DEFAUTS }), purge: ['site'] },
  textes: { cle: textes.CLE, schema: textes.SCHEMA_TEXTES, defauts: () => structuredClone(textes.DEFAUTS_TEXTES), purge: ['site'] },
};
