// Textes des e-mails envoyés aux clients, modifiables dans l'admin (Réglages › E-mails, app_settings « site:emails »).
// Les valeurs ci-dessous sont celles par défaut. {mot} est remplacé à l'envoi ; **texte** passe en gras ;
// un retour à la ligne devient un saut de ligne. Tout est échappé : le texte de l'admin ne peut pas injecter de HTML.
const { lireReglage, oublierReglages } = require('./reglages-site');

const CLE = 'site:emails';

const DEFAUTS_EMAILS = {
    contact: 'admin@makenaevents.com',
    billet: {
        photo: true,
        sujet: 'You\'re in! Your ticket for {event}',
        titre: 'Your ticket is ready',
        bouton: 'Open my ticket',
        intro: 'Hey {name}, thank you for booking with Makena. Your ticket for **{event}** is right below.\nWe scan the QR code at the door, so keep this email handy on your phone.',
        aide: 'Can\'t see your QR code, or something looks off? Write to us at {contact} and we\'ll sort it out.'
    },
    pass: {
        photo: true,
        sujet: 'You\'re in! Your {count} Makena tickets',
        titre: 'Your Makena Pass is ready',
        bouton: 'Open this ticket',
        intro: 'Hey {name}, you\'re all set for **{count} events** with us.\nEach event has its own ticket below, with its own QR code. At the door, just show the one for that day.',
        fin: 'Questions? We\'re here: {contact}'
    },
    acompte: {
        sujet: 'Your spot is secured: {trip} · {ref}',
        titre: 'Your spot is secured',
        intro: 'Hey {name}, your deposit for **{trip}** is in. Your spot is officially yours.\nEverything you need is below. Keep this email: your booking reference is **{ref}**.'
    },
    colocation: {
        sujet: 'You\'re in for {trip} · {ref}',
        titre: 'You\'re in. Next up: your roommate',
        intro: 'Hey {name}, your deposit for **{trip}** is confirmed and your spot is secured.\nThe next step is on us: Makena will personally match you with compatible roommate(s) and introduce you before the trip.'
    },
    relance: {
        sujet: '{name}, your {trip} booking is almost done',
        titre: 'Almost there, {name}',
        intro: 'You started booking **{trip}**, but the deposit wasn\'t completed, so your spot is **not reserved yet**.\nPick up right where you left off.',
        urgence: '**Good to know:** a spot is only held once your deposit is paid.',
        bouton: 'Finish my booking →',
        heures: 24,
        heure: 10
    },
    solde: {
        sujet: 'You\'re fully paid for {trip} · {ref}',
        titre: 'You\'re 100% confirmed',
        intro: 'Hey {name}, your final payment is in: you\'re **100% confirmed** for **{trip}**.\nWe can\'t wait to see you there.'
    },
    annonce: {
        theme: 'ocean',
        sujet: '{name}, Punta Cana 2026 is open 🌴',
        etiquette: '✈ Makena Group Travel · 2026',
        titre: 'Hey {name}, bookings are open',
        intro: 'Punta Cana 2026 is officially live: 5 days, 5 themed events, and zero planning on your end.\n\nThe full itinerary got an upgrade. Boat party, three themed pool parties, an adventure day, a group dinner and more, all included in the price.',
        bouton: 'Reserve my spot →',
        lien: '/trips',
        programme_titre: 'The itinerary',
        programme: [
            { jour: 'WED', titre: 'Arrival + Welcome Mixer + All White Pool Party', texte: 'Private transfers · Check-in · Welcome gift bag · All white pool party to kick things off' },
            { jour: 'THU', titre: 'Boat Party + Group Dinner', texte: 'Full-day boat party · Open bar · DJ · Group dinner & fun activities in the evening' },
            { jour: 'FRI', titre: 'Pink Pool Party + Interactive Games', texte: 'Daytime pink pool party · Evening interactive group games & activities' },
            { jour: 'SAT', titre: 'Adventure Day + Neon Pool Party', texte: 'Morning dune buggies & zip-lining · Finish the night with a neon pool party' },
            { jour: 'SUN', titre: 'Group Breakfast + Goodbye Drinks', texte: 'Last morning together · Group breakfast · Goodbye drinks · Group photo · Airport transfers' }
        ],
        prix_titre: 'Price per person',
        prix: [
            { nom: 'Triple Share', note: '⚠ Very Limited', prix: '$650' },
            { nom: 'Double Share', note: '★ Most Popular', prix: '$799' },
            { nom: 'Single Room', note: '', prix: '$1,399' }
        ],
        prix_note: '$250 non-refundable deposit per person to secure your spot · Flights not included · Balance due date TBC',
        inclus_titre: 'Everything included',
        inclus: 'Boat Party (Open Bar + DJ)\nAll White Pool Party\nPink Pool Party\nNeon Pool Party\nAdventure Day (Buggies + Zip-line)\nPrivate Group Dinner\nAll Meals & Drinks at Resort\nRound-Trip Airport Transfers\nMakena Welcome Gift Bag\n5-Star All-Inclusive Resort',
        second_bouton: '▶ See the full trip deck',
        second_lien: '/punta-cana-deck.html',
        whatsapp_bouton: 'Join the WhatsApp group',
        whatsapp: 'https://chat.whatsapp.com/JNc6URa4lsh5qwROm2Inxn?mode=gi_t',
        pied: 'You\'re getting this because you told us you were interested in a Makena group trip.'
    },
    panier: {
        actif: true,
        theme: 'makena',
        sujet: '{name}, your Makena tickets are still waiting',
        titre: 'Still coming, {name}?',
        intro: 'You started an order but didn\'t get to the end. Nothing is held until payment, and the price moves up with each release.',
        bouton: 'Finish my order →',
        pied: 'You\'re getting this because you agreed to hear from Makena at checkout. To stop these emails, just write to {contact}.'
    },
    groupe_orga: {
        photo: true,
        sujet: 'Your group for {event} is set',
        titre: '{count} spots saved, {name}',
        intro: 'Nice one! Each friend got their own link to pay their share ({amount}). Pay yours now, then follow who has paid on your group page.\nSpots not paid by **{deadline}** go back on sale.',
        bouton: 'Open my group →'
    },
    groupe_invite: {
        photo: true,
        sujet: '{organizer} saved you a spot at {event}',
        titre: 'Your spot is saved, {name}',
        intro: '{organizer} is getting the group together for **{event}** and saved a spot for you.\nPay your share of **{amount}** before **{deadline}** to get your ticket. After that, the spot goes back on sale.',
        bouton: 'Pay my share →'
    },
    groupe_rappel: {
        actif: true,
        photo: true,
        sujet: '{name}, your spot at {event} is still waiting',
        titre: 'Pay your share before {deadline}',
        intro: 'Quick reminder: {organizer} saved you a spot at **{event}**. Pay your share (**{amount}**) by **{deadline}** to keep it. After that, it goes back on sale.',
        bouton: 'Pay my share →'
    },
    groupe_fin: {
        photo: true,
        sujet: 'Your group for {event}: the final list',
        titre: '{paid} of {count} spots paid',
        intro: 'Hey {name}, the payment window is now closed. Every paid ticket is confirmed and sent to each person. Unpaid spots went back on sale.',
        bouton: 'See my group →'
    },
    groupe_retire: {
        sujet: 'Your spot at {event} was released',
        titre: '{organizer} updated the group',
        intro: 'Hi {name}, {organizer} took you off the group for **{event}**, so your spot went back on sale. Nothing was charged.\nStill want to be there? You can get your own ticket on our site.',
        bouton: 'See tickets →'
    },
    groupe_annule: {
        sujet: 'The group for {event} was cancelled',
        titre: '{organizer} cancelled the group',
        intro: 'Hi {name}, the group for **{event}** has been cancelled, and your unpaid spot went back on sale. Nothing was charged.\nStill want to be there? You can get your own ticket on our site.',
        bouton: 'See tickets →'
    },
    ambassadeur: {
        sujet: 'Welcome to the Makena Ambassadors, {name} 🎉',
        titre: 'You\'re in, {name}!',
        intro: 'Your application is approved: welcome to the team. Share your code with your people. It gives them **{percent}% off** Makena tickets, and every ticket sold with it counts toward your commission.',
        code_titre: 'Your code',
        fin: 'Questions? Just reply to this email or write to {contact}.'
    },
    fp_confirmation: {
        sujet: 'Your payment plan for {event} is set',
        titre: 'Your payment plan is set',
        intro: 'Hey {name}, your first payment of **{amount}** is done, and your tickets for **{event}** are on their way in a separate email.\nThe next payments will be taken from the same card on the dates below. Nothing else to do.'
    },
    fp_rappel: {
        actif: true,
        sujet: 'Heads-up: {amount} for {event} on {date}',
        titre: 'Your next payment is coming up',
        intro: 'Hey {name}, payment {n} of {count} (**{amount}**) for **{event}** will be taken from your card on **{date}**.'
    },
    fp_recu: {
        sujet: 'Payment received: {event} ({n} of {count})',
        titre: 'Payment received, thank you',
        intro: 'Hey {name}, we received **{amount}** for **{event}**. That\'s payment {n} of {count} done. Thank you!'
    },
    fp_echec: {
        sujet: 'Your payment for {event} didn\'t go through',
        titre: 'Your payment didn\'t go through',
        intro: 'Hey {name}, your card was declined for **{amount}** ({event}). We\'ll try again on **{retry}**.\nTo use another card, tap the button below.',
        bouton: 'Update my card'
    },
    fp_annulation: {
        sujet: 'Your tickets for {event} are cancelled',
        titre: 'Your tickets are cancelled',
        intro: 'Hey {name}, we\'re sorry to send this one. Your card was declined several times, so your payment plan and your tickets for **{event}** have been cancelled.\nIf you think this is a mistake, or you need help, write to us at {contact}. We\'ll look into it with you.'
    },
    invitation_cadeau: {
        sujet: 'Your next Makena night is on us, {name}',
        titre: 'You earned {nights}',
        intro: 'Your friends booked **{count} nights** with your invite link. Thank you for bringing them! Enter this code in your cart at checkout to get {nights} on us.',
        code_titre: 'Your code (one use)',
        validite: 'Valid until {until}.',
        bouton: 'Pick my free night',
        ambassadeur: 'Always bringing friends? Become a Makena ambassador',
        fin: 'Questions? Write to {contact}.'
    },
    invitation_progres: {
        sujet: '{done} of {count}: {left} more for {nights}',
        titre: 'A friend just booked with your link',
        intro: 'Hey {name}, nice! Your friends have booked **{done} of {count} nights** with your invite link. **{left} more** to get {nights} on us.',
        bouton: 'Share my link again',
        fin: 'Questions? Write to {contact}.'
    },
    retrouver: {
        photo: true,
        sujet: 'Here are your Makena tickets',
        titre: 'Here are your tickets',
        intro: 'You asked for your tickets, so here they are. Show the QR code at the door and you\'re in.',
        bouton: 'Open my ticket',
        fin: 'Didn\'t ask for this? You can safely ignore this email. Questions? Write to {contact}.'
    },
    attente: {
        actif: true,
        theme: 'auto',
        sujet: 'A spot just opened for {event}',
        titre: 'Good news: {event} has tickets again',
        intro: 'You joined the waitlist for **{event}**, and a spot just came back on sale. It goes to whoever books first.',
        bouton: 'Get my ticket →'
    },
    ouverture: {
        actif: true,
        theme: 'auto',
        heure: 9,
        sujet: '{city} is open: get your tickets',
        titre: '{city} tickets are on sale',
        intro: 'Hey {name}, you asked to be the first to know. Tickets for {city}, **{dates}**, are on sale now. Prices go up with each release.',
        bouton: 'Get my tickets →',
        pied: 'You get this email because you tapped “Get notified” for {city} on makenaevents.com.'
    },
    ouverture_sejour: {
        actif: true,
        theme: 'auto',
        heure: 9,
        sujet: '{city}: bookings are open',
        titre: '{city} is open for booking',
        intro: 'Hey {name}, you asked to be the first to know. Bookings for {city}, **{dates}**, are open now.',
        bouton: 'See the trip →',
        pied: 'You get this email because you joined the {city} list on makenaevents.com.'
    },
    ouverture_rappel: {
        actif: true,
        theme: 'auto',
        jours: 3,
        heure: 9,
        sujet: 'Still thinking about {city}?',
        titre: 'Your {city} plans are waiting',
        intro: 'Hey {name}, you asked us to tell you when {city} opened, and it did. It\'s on **{dates}**, and you can still book.\nIf it\'s a yes, pick your spot now and it\'s done.',
        bouton: 'See what\'s open →',
        pied: 'You get this one reminder because you tapped “Get notified” for {city} on makenaevents.com.'
    },
    /* annonces écrites depuis Ventes › Inscrits › Écrire : point de départ de chaque modèle */
    camp_ouverture: {
        theme: 'auto',
        etiquette: 'On sale now',
        sujet: '{city} is open: get your tickets',
        titre: '{city} is on sale',
        intro: 'Hey {name}, tickets for {city} are on sale now. **{dates}**.\nPrices go up with each release, so the first ones pay less.',
        bouton: 'Get my tickets'
    },
    camp_release: {
        theme: 'auto',
        etiquette: 'New release',
        sujet: 'A new release just opened for {city}',
        titre: 'New release, new chance',
        intro: 'Hey {name}, a new release is open for {city}. Prices go up with each release, so book now if you want this one.',
        bouton: 'Book at this price'
    },
    camp_derniere: {
        theme: 'auto',
        etiquette: 'Last call',
        sujet: 'Last call for {city}',
        titre: 'Last call for {city}',
        intro: 'Hey {name}, {city} is getting close: **{dates}**. If you have been waiting to book, now is the time.',
        bouton: 'Get my spot'
    },
    camp_voyage: {
        theme: 'auto',
        etiquette: 'Group trip',
        sujet: '{city}: come with us',
        titre: '{city}, with the crew',
        intro: 'Hey {name}, our next group trip is here: {city}, **{dates}**. Come alone or bring your people, we plan the week.',
        bouton: 'See the trip'
    },
    camp_libre: {
        theme: 'makena',
        etiquette: '',
        sujet: 'News from Makena',
        titre: 'Hey {name}',
        intro: 'Write your message here.',
        bouton: 'See more'
    },
    /* envois automatiques, coupés tant que l'Admin ne les a pas essayés puis allumés (lib/envois-auto.js) */
    auto_release: {
        theme: 'auto',
        heure: 10,
        etiquette: 'New release',
        sujet: '{release} is open for {city}',
        titre: '{release} just opened',
        intro: 'Hey {name}, **{release}** is now on sale for {city}, **{dates}**. Prices go up with each release, so book now if you want this one.',
        bouton: 'Book at this price',
        pied: 'You get this email because you asked us to tell you about {city}.'
    },
    auto_derniere: {
        theme: 'auto',
        jours: 7,
        heure: 10,
        etiquette: 'Last call',
        sujet: 'Last call for {city}',
        titre: 'Last call for {city}',
        intro: 'Hey {name}, {city} is getting close: **{dates}**. If you have been waiting to book, now is the time.',
        bouton: 'Get my spot',
        pied: 'You get this email because you asked us to tell you about {city}.'
    },
    auto_solde: {
        theme: 'makena',
        jours: 14,
        jours2: 3,
        heure: 10,
        sujet: '{name}, your {trip} balance is due {date}',
        titre: 'Your balance is due soon',
        intro: 'Hey {name}, your spot on **{trip}** is booked and your deposit is in. The rest, **{amount}**, is due by **{date}**.\nYou can pay it now in one minute.',
        bouton: 'Pay my balance',
        pied: 'Booking {ref}. A question about your trip? Write to {contact}.'
    },
    auto_pause: 3,
    camp_pied: 'You get this email because you signed up on makenaevents.com.',
    soiree_veille: {
        photo: true,
        actif: true,
        sujet: 'See you tomorrow at {event}',
        titre: '{event} is tomorrow',
        intro: 'Hey {name}, it\'s almost time! Your ticket is in your inbox. We scan the QR code at the door, so keep it handy on your phone.',
        conseils_voir: true,
        conseils_titre: 'Before you go',
        conseils: 'Charge your phone: your QR code is on it.\nCheck the details just above.\nComing with friends? Each person shows their own QR code.',
        bouton: 'See the event'
    },
    soiree_jour: {
        photo: true,
        actif: true,
        sujet: 'Today: {event}',
        titre: 'See you today, {name}',
        intro: 'Today\'s the day! Have your QR code ready at the door, and come ready to dance 🤍',
        conseils_voir: true,
        conseils_titre: 'Today, in short',
        conseils: 'Your QR code open on your phone.\nCheck the details just above.\nComing with friends? Each person shows their own QR code.',
        bouton: 'See the event'
    },
    soiree_lendemain: {
        photo: true,
        actif: true,
        sujet: 'How was {event}?',
        titre: 'How was {event}?',
        intro: 'Thank you for coming, {name}. We hope you had the best time.\nTap a star to rate the party: it takes 10 seconds and helps us make the next one even better.',
        bouton: 'Leave my review',
        seuil_avis: 4,
        mots_interdits: ''
    },
    candidature: { destinataire: 'admin@makenaevents.com' },
    messages: { destinataire: 'admin@makenaevents.com' },
    surveillance: { actif: true },
    notifications: [], /* [{ email, ventes, problemes, messages, candidatures }] : qui dans l'équipe reçoit quoi */
    pied: '© {year} Makena Entertainment · makenaevents.com'
};

let actuels = DEFAUTS_EMAILS;

/** Fusion profonde : les valeurs de l'admin remplacent celles du code, champ par champ ; une liste remplace la liste. */
function fusion(d, v) {
    if (Array.isArray(d)) return Array.isArray(v) ? v : d;
    if (d && typeof d === 'object') {
        const r = {};
        for (const k of Object.keys(d)) r[k] = fusion(d[k], v && typeof v === 'object' ? v[k] : undefined);
        return r;
    }
    return typeof v === typeof d && (typeof v !== 'string' || v.trim() !== '') ? v : d;
}

function appliquerEmails(reglage) { actuels = fusion(DEFAUTS_EMAILS, reglage && typeof reglage === 'object' ? reglage : null); }

async function chargerEmails(opts) {
    const r = await lireReglage(CLE, opts);
    if (r.neuve) appliquerEmails(r.valeur);
    return r.ok;
}

function emails() { return actuels; }
function oublierEmails() { oublierReglages(CLE); appliquerEmails(null); }

const { echapper } = require('./html');

/** Texte brut (sujet) : {mot} remplacé, ** retirés. */
function texte(modele, valeurs = {}) {
    const v = { contact: actuels.contact, year: String(new Date().getFullYear()), ...valeurs };
    return String(modele ?? '').replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(v, k) ? String(v[k] ?? '') : m)).replace(/\*\*/g, '');
}

/** HTML : texte échappé, {mot} remplacé (valeur échappée), **gras**, sauts de ligne. */
function html(modele, valeurs = {}, gras = 'color:#fff') {
    const v = { contact: actuels.contact, year: String(new Date().getFullYear()), ...valeurs };
    return echapper(modele)
        .replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(v, k) ? echapper(v[k]) : m))
        .replace(/\*\*(.+?)\*\*/g, `<strong style="${gras}">$1</strong>`)
        .replace(/\r?\n/g, '<br>');
}

/** Adresses de l'équipe qui ont coché cette notification ; personne : l'adresse de secours (aucune pour les ventes). */
const SECOURS = { problemes: 'messages', messages: 'messages', candidatures: 'candidature' };
function destinataires(quoi) {
    const choisis = [...new Set(emails().notifications.filter(p => p && p[quoi] === true).map(p => String(p.email || '').trim().toLowerCase()).filter(Boolean))];
    return choisis.length || !SECOURS[quoi] ? choisis : [emails()[SECOURS[quoi]].destinataire];
}

module.exports = { fusion, destinataires, CLE, DEFAUTS_EMAILS, appliquerEmails, chargerEmails, emails, oublierEmails, texte, html, echapper };
