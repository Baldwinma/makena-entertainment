// Textes des e-mails envoyés aux clients, modifiables dans l'admin (Réglages › E-mails, app_settings « site:emails »).
// Les valeurs ci-dessous sont celles par défaut. {mot} est remplacé à l'envoi ; **texte** passe en gras ;
// un retour à la ligne devient un saut de ligne. Tout est échappé : le texte de l'admin ne peut pas injecter de HTML.
const { lireReglage, oublierReglages } = require('./reglages-site');

const CLE = 'site:emails';

const DEFAUTS_EMAILS = {
    contact: 'admin@makenaevents.com',
    billet: {
        sujet: 'Your Makena ticket: {event}',
        titre: 'Your Makena Ticket',
        intro: 'Thank you for your purchase. Keep this email ready for entry.',
        aide: 'If you do not receive the QR code in your email, contact {contact}.'
    },
    pass: {
        sujet: 'Your Makena tickets — {count} events',
        titre: 'Your Makena Pass',
        intro: 'Hey {name} — you\'re all set. Below are your individual tickets for each event. Show the QR code at the door for the event you\'re attending.',
        fin: 'Questions? Contact us at {contact}'
    },
    acompte: {
        sujet: '🎉 Deposit Confirmed — {trip} · {ref}',
        titre: 'Deposit Confirmed!',
        intro: 'You\'re locked in for **{trip}**.\nYour spot is secured — here\'s everything you need.'
    },
    colocation: {
        sujet: '🤝 You\'re on the List — {trip} · {ref}',
        titre: 'You\'re on the List!',
        intro: 'Your deposit is confirmed for **{trip}**.\nMakena will personally match you with compatible roommate(s) and make introductions before the trip.'
    },
    relance: {
        sujet: '{name}, your {trip} spot isn\'t reserved yet',
        titre: 'Hey {name}, you left something behind',
        intro: 'You started booking **{trip}** but never completed your deposit.\nYour spot is **NOT** reserved yet.',
        urgence: '**Heads up:** Spots are filling up fast — don\'t lose yours.',
        bouton: 'Complete My Booking →'
    },
    solde: {
        sujet: '🎊 You\'re Fully Paid — {trip} · {ref}',
        titre: 'You\'re Fully Paid!',
        intro: 'Your payment is complete — you are **100% confirmed** for\n**{trip}**. We can\'t wait to see you there.'
    },
    annonce: {
        sujet: '{name}, Punta Cana 2026 is Live 🌴 — Boat Party, 3 Pool Parties & More',
        etiquette: '✈ Makena Group Travel · 2026',
        titre: 'Hey {name}, bookings are open.',
        intro: 'Punta Cana 2026 is officially live — 5 days, 5 themed events, zero planning on your end.\n\nWe\'ve upgraded the full itinerary. Boat party, three themed pool parties, adventure day, group dinner, and more — all included in the price.',
        bouton: 'Reserve My Spot →',
        lien: '/trips',
        programme_titre: 'The Itinerary',
        programme: [
            { jour: 'WED', titre: 'Arrival + Welcome Mixer + All White Pool Party', texte: 'Private transfers · Check-in · Welcome gift bag · All white pool party to kick things off' },
            { jour: 'THU', titre: 'Boat Party + Group Dinner', texte: 'Full-day boat party · Open bar · DJ · Group dinner & fun activities in the evening' },
            { jour: 'FRI', titre: 'Pink Pool Party + Interactive Games', texte: 'Daytime pink pool party · Evening interactive group games & activities' },
            { jour: 'SAT', titre: 'Adventure Day + Neon Pool Party', texte: 'Morning dune buggies & zip-lining · Finish the night with a neon pool party' },
            { jour: 'SUN', titre: 'Group Breakfast + Goodbye Drinks', texte: 'Last morning together · Group breakfast · Goodbye drinks · Group photo · Airport transfers' }
        ],
        prix_titre: 'Pricing Per Person',
        prix: [
            { nom: 'Triple Share', note: '⚠ Very Limited', prix: '$650' },
            { nom: 'Double Share', note: '★ Most Popular', prix: '$799' },
            { nom: 'Single Room', note: '', prix: '$1,399' }
        ],
        prix_note: '$250 non-refundable deposit per person to secure your spot · Flights not included · Balance due date TBC',
        inclus_titre: 'Everything\'s Included',
        inclus: 'Boat Party (Open Bar + DJ)\nAll White Pool Party\nPink Pool Party\nNeon Pool Party\nAdventure Day (Buggies + Zip-line)\nPrivate Group Dinner\nAll Meals & Drinks at Resort\nRound-Trip Airport Transfers\nMakena Welcome Gift Bag\n5-Star All-Inclusive Resort',
        second_bouton: '▶ View the Full Trip Deck',
        second_lien: '/punta-cana-deck.html',
        whatsapp_bouton: 'Join the WhatsApp Group',
        whatsapp: 'https://chat.whatsapp.com/JNc6URa4lsh5qwROm2Inxn?mode=gi_t',
        pied: 'You\'re receiving this because you expressed interest in a Makena group trip.'
    },
    panier: {
        sujet: '{name}, your Makena tickets are still in your cart',
        titre: 'Your tickets are waiting, {name}',
        intro: 'You started an order but didn\'t finish it. Nothing is reserved until you pay, and prices go up with each release.',
        bouton: 'Finish my order →',
        pied: 'You get this email because you agreed to hear from Makena at checkout. Contact {contact} to stop.'
    },
    groupe_orga: {
        sujet: 'Your group for {event} is set',
        titre: '{count} spots saved, {name}',
        intro: 'Each friend got their own link to pay their share ({amount}). Pay yours now and follow who has paid on your group page. Spots not paid by **{deadline}** go back on sale.',
        bouton: 'Open my group →'
    },
    groupe_invite: {
        sujet: '{organizer} saved you a spot at {event}',
        titre: 'Your spot is saved, {name}',
        intro: '{organizer} is booking {event} for the group. Pay your share of **{amount}** before **{deadline}** to get your ticket. After that, your spot goes back on sale.',
        bouton: 'Pay my share →'
    },
    groupe_rappel: {
        sujet: '{name}, your spot at {event} is still waiting',
        titre: 'Pay your share before {deadline}',
        intro: '{organizer} saved you a spot at {event}. If your share ({amount}) isn’t paid by **{deadline}**, your spot goes back on sale.',
        bouton: 'Pay my share →'
    },
    groupe_fin: {
        sujet: 'Your group for {event}: final list',
        titre: '{paid} of {count} spots paid',
        intro: 'The payment window is closed. Paid tickets are confirmed and sent to each person. Unpaid spots went back on sale.',
        bouton: 'See my group →'
    },
    groupe_retire: {
        sujet: 'Your spot at {event} was released',
        titre: '{organizer} updated the group',
        intro: 'Hi {name}, {organizer} took you off the group for {event}, so your spot went back on sale. Nothing was charged. You can still get your own ticket on our site.',
        bouton: 'See tickets →'
    },
    groupe_annule: {
        sujet: 'The group for {event} was cancelled',
        titre: '{organizer} cancelled the group',
        intro: 'Hi {name}, the group for {event} is cancelled and your unpaid spot went back on sale. Nothing was charged. You can still get your own ticket on our site.',
        bouton: 'See tickets →'
    },
    ambassadeur: {
        sujet: 'Welcome to the Makena Ambassadors, {name} 🎉',
        titre: 'You\'re in, {name}!',
        intro: 'Your application is approved. Share your code with your community: it gives them **{percent}% off** Makena tickets, and every ticket sold with it counts toward your commission.',
        code_titre: 'Your code',
        fin: 'Questions? Reply to this email or contact {contact}.'
    },
    fp_confirmation: {
        sujet: 'Your payment plan — {event}',
        titre: 'Your payment plan is set',
        intro: 'Hey {name}, your first payment of **{amount}** is done and your tickets are on their way in a separate email.\nThe next payments will be taken from the same card on the dates below.'
    },
    fp_rappel: {
        sujet: 'Reminder: {amount} for {event} on {date}',
        titre: 'Your next payment is coming up',
        intro: 'Hey {name}, payment {n} of {count} (**{amount}**) will be taken from your card on **{date}**.'
    },
    fp_recu: {
        sujet: 'Payment received — {event} ({n} of {count})',
        titre: 'Payment received',
        intro: 'Hey {name}, we received **{amount}** for {event}. Thank you!'
    },
    fp_echec: {
        sujet: 'Your payment for {event} was declined',
        titre: 'Your payment didn\'t go through',
        intro: 'Hey {name}, your card was declined for **{amount}** ({event}). We\'ll try again on **{retry}**. To use another card, tap the button below.',
        bouton: 'Update my card'
    },
    fp_annulation: {
        sujet: 'Your {event} tickets are cancelled',
        titre: 'Your tickets are cancelled',
        intro: 'Hey {name}, your card was declined several times, so your payment plan and your tickets for {event} are cancelled. Questions? Contact {contact}.'
    },
    invitation_cadeau: {
        sujet: 'Your next Makena night is on us, {name}',
        titre: 'You earned {nights}',
        intro: 'Your friends booked **{count} nights** with your invite link. Thank you! Type this code in your cart at checkout to get {nights} on us.',
        code_titre: 'Your code (one use)',
        validite: 'Use it by {until}.',
        bouton: 'Pick my free night',
        ambassadeur: 'Bring friends often? Become a Makena ambassador',
        fin: 'Questions? Contact {contact}.'
    },
    invitation_progres: {
        sujet: '{done} of {count}: {left} more for {nights}',
        titre: 'A friend just booked with your link',
        intro: 'Hey {name}, your friends have booked **{done} of {count} nights** with your invite link. **{left} more** and {nights} is on us.',
        bouton: 'Share my link again',
        fin: 'Questions? Contact {contact}.'
    },
    retrouver: {
        sujet: 'Your Makena tickets',
        titre: 'Here are your tickets',
        intro: 'You asked for your tickets. Show the QR code at the door.',
        code: 'Ticket code',
        bouton: 'Open ticket',
        fin: 'You did not ask for this? You can ignore this email. Questions? Contact {contact}.'
    },
    attente: {
        sujet: 'A spot just opened for {event}',
        titre: 'Good news: {event} has tickets again',
        intro: 'You joined the waitlist for {event}. A spot just came back on sale. It goes to whoever books first.',
        bouton: 'Get my ticket →'
    },
    ouverture: {
        actif: true,
        heure: 9,
        sujet: '{city} is open: get your tickets',
        titre: '{city} tickets are on sale',
        intro: 'Hey {name}, you asked to be the first to know. Tickets for {city}, **{dates}**, are on sale now. Prices go up with each release.',
        bouton: 'Get my tickets →',
        pied: 'You get this email because you tapped “Get notified” for {city} on makenaevents.com.'
    },
    ouverture_sejour: {
        actif: true,
        heure: 9,
        sujet: '{city}: bookings are open',
        titre: '{city} is open for booking',
        intro: 'Hey {name}, you asked to be the first to know. Bookings for {city}, **{dates}**, are open now.',
        bouton: 'See the trip →',
        pied: 'You get this email because you joined the {city} list on makenaevents.com.'
    },
    soiree_veille: {
        actif: true,
        sujet: 'See you tomorrow at {event}',
        titre: '{event} is tomorrow',
        intro: 'Hey {name}, your ticket is ready in your inbox. Keep it handy: we scan the QR code at the door.',
        bouton: 'See the event'
    },
    soiree_jour: {
        actif: true,
        sujet: '{event} is tonight',
        titre: 'Tonight: {event}',
        intro: 'Hey {name}, see you tonight. Have your QR code ready at the door, and bring a photo ID.',
        bouton: 'See the event'
    },
    soiree_lendemain: {
        actif: true,
        sujet: 'How was {event}?',
        titre: 'How was {event}?',
        intro: 'Thanks for coming, {name}. Tap a star to rate the night: it takes 10 seconds and helps the next guests.',
        bouton: 'Leave my review',
        seuil_avis: 4,
        mots_interdits: ''
    },
    candidature: { destinataire: 'admin@makenaevents.com' },
    messages: { destinataire: 'admin@makenaevents.com' },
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

module.exports = { CLE, DEFAUTS_EMAILS, appliquerEmails, chargerEmails, emails, oublierEmails, texte, html, echapper };
