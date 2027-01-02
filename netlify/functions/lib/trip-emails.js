const { delai } = require('./delais');
// Textes et chiffres des séjours : lib/trips.js (valeurs du code + écran « Séjours » de l'admin).
const { configEmail, chargerSejours } = require('./trips');
const { entetes, lienPied } = require('./desinscription');
const mails = require('./emails-site');
const gab = require('./gabarit-mail');
const { processingFee: fraisCarte } = require('./currency');

const { echapper } = require('./html');

/** Config d'e-mail du séjour, textes échappés pour le HTML ; `brut` garde les textes pour les sujets. */
function getTripConfig(tripId) {
    const brut = configEmail(tripId) || configEmail('PC2026');
    const c = { brut };
    for (const [k, v] of Object.entries(brut)) c[k] = typeof v === 'string' ? echapper(v) : v;
    c.roomLabels = Object.fromEntries(Object.entries(brut.roomLabels).map(([k, f]) => [k, r => echapper(f(r))]));
    return c;
}

function getRoomLabel(config, roomType, isRoommate) {
    const labelFn = config.roomLabels[roomType];
    if (!labelFn) return roomType;
    return labelFn(isRoommate);
}

const G = 'color:inherit';
/** Voyageurs : nom, puis adresse dessous (une adresse longue ne tient pas dans une colonne de téléphone). */
const voyageurs = guests => (guests || []).map((g, i) => [`Guest ${i + 1}${i === 0 ? ' (You)' : ''}`,
    `${mails.echapper(g.first_name)}${g.last_name ? ' ' + mails.echapper(g.last_name) : ''}<br><span style="font-weight:400;font-size:14px;color:${gab.C.clair}">${mails.echapper(g.email)}</span>`]);
/** Bloc du groupe WhatsApp : bouton seulement si le lien existe. */
const blocWhatsapp = (titre, texte, lien) => gab.rangee(gab.carte(gab.surtitre(titre) + `<p style="margin:0;font-size:16px;line-height:1.5">${texte}</p>`
    + (lien ? `<div style="padding-top:16px">${gab.bouton(lien, 'Join the WhatsApp Group')}</div>` : '')));
const piedSejour = () => `${mails.html(mails.emails().pied, {}, G)}<br>Questions? Message us on WhatsApp or reply to this email.`;

/** Le service d'e-mail doit être configuré : sinon l'envoi échoue au lieu d'être compté comme fait. */
function exigerEnvoi() {
    if (!process.env.RESEND_API_KEY || !process.env.TICKET_FROM_EMAIL) throw new Error('Email sending is not configured (RESEND_API_KEY / TICKET_FROM_EMAIL).');
}

async function envoyerUn(to, subject, html) {
    const res = await fetch('https://api.resend.com/emails', {
        signal: delai(),
        method: 'POST',
        headers: { 'Authorization': `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.TICKET_FROM_EMAIL, to, subject, html })
    });
    if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`Resend API error ${res.status} (${to}): ${errBody}`);
    }
}

/** Envoie à chaque destinataire ; un refus n'empêche pas les suivants, puis l'échec est signalé avec les adresses concernées. */
async function envoyerATous(destinataires, subject, html) {
    const echecs = [];
    for (const to of destinataires) {
        try { await envoyerUn(to, subject, html); } catch (err) { echecs.push(err.message); }
    }
    if (echecs.length) throw new Error(`${echecs.length}/${destinataires.length} email(s) not sent: ${echecs.join(' | ')}`);
}

/** Montant tel que payé : « €1,137.23 », « $206.28 ». Devise inconnue → dollars. */
function montant(cents, devise) {
    const d = String(devise || 'usd').toUpperCase();
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: d, currencyDisplay: 'narrowSymbol' }).format((cents || 0) / 100); }
    catch { return '$' + ((cents || 0) / 100).toFixed(2); }
}

/** `paiement` = { amount_total, currency } de la session Stripe (webhook) : montant réellement payé, dans sa devise. */
async function sendTripConfirmationEmail(supabase, bookingId, paiement = null) {
    await Promise.all([chargerSejours(), mails.chargerEmails()]);
    exigerEnvoi();

    const { data: booking } = await supabase
        .from('trip_bookings')
        .select('*')
        .eq('id', bookingId)
        .single();

    if (!booking) throw new Error('Trip booking not found: ' + bookingId);

    const config = getTripConfig(booking.trip_id);
    const bookingRef = booking.booking_ref;

    const { data: guests } = await supabase
        .from('trip_booking_guests')
        .select('*')
        .eq('booking_id', bookingId)
        .order('guest_number');

    const isRoommate = booking.needs_roommate === true;
    const depositPerPerson = (booking.deposit_per_person || config.depositPerPerson * 100) / 100;
    const chargedPerPerson = depositPerPerson + config.depositFee;
    const chargedTotal = (chargedPerPerson * booking.guest_count).toFixed(2);
    const totalite = booking.payment_type === 'full';
    // Montant affiché : celui de Stripe s'il est connu (devise réelle) ; sinon le calcul en dollars.
    const prixCents = Math.round(booking.price_per_person || 0);
    const payeTexte = paiement && Number.isFinite(paiement.amount_total)
        ? montant(paiement.amount_total, paiement.currency)
        : (totalite ? montant((prixCents + fraisCarte(prixCents, 'USD')) * booking.guest_count, 'usd') : '$' + chargedTotal);
    const roomLabel = getRoomLabel(config, booking.room_type, isRoommate);

    const modele      = mails.emails()[totalite ? 'solde' : (isRoommate ? 'colocation' : 'acompte')];
    const valeurs     = { trip: config.brut.tripName, ref: booking.booking_ref, name: booking.primary_first_name || 'there' };

    const whatsappSubtext = isRoommate ? config.whatsappRoommateText : config.whatsappConfirmText;

    const legalText = totalite
        ? `<strong>Reminder:</strong> Your ${payeTexte} payment is <strong>non-refundable and non-transferable</strong>. Your trip is paid in full: no balance is due. Flights are not included. Keep your booking reference <strong>${bookingRef}</strong> for your records.`
        : isRoommate
        ? `<strong>Reminder:</strong> Your ${payeTexte} deposit is <strong>non-refundable and non-transferable</strong>. Makena will match you with compatible roommate(s) — if no match is possible we will contact you directly. The remaining balance will be communicated closer to the travel date. Flights not included. Keep your reference <strong>${bookingRef}</strong> for your records.`
        : `<strong>Reminder:</strong> Your $${(depositPerPerson * booking.guest_count).toFixed(0)} deposit is <strong>non-refundable and non-transferable</strong>. The remaining balance will be communicated by Makena Entertainment closer to the travel date. Flights are not included. Keep your booking reference <strong>${bookingRef}</strong> for your records.`;

    const html = gab.page({ titre: mails.html(modele.titre, valeurs, G), rangees: [
        gab.texte(mails.html(modele.intro, valeurs, G)),
        gab.blocCode('Booking Reference', booking.booking_ref || ''),
        gab.tableau('Booking Details', [
            ['Room Type', roomLabel], ['Destination', config.destination], ['Accommodation', config.resort], ['Travel Dates', config.dates],
            [totalite ? 'Paid in full' : 'Deposit paid', payeTexte, true],
            ['Trip price / person', '$' + (booking.price_per_person / 100).toLocaleString()],
        ]),
        gab.tableau(isRoommate ? 'Your Booking' : 'Your Group', [...voyageurs(guests), ...(isRoommate ? [['Roommate(s)', "To be matched by Makena. We'll introduce you before the trip."]] : [])]),
        blocWhatsapp(config.whatsappLink ? 'Next Step' : "What's Next", whatsappSubtext, config.brut.whatsappLink),
        gab.petit(legalText),
    ], pied: piedSejour() });

    const subject = mails.texte(modele.sujet, valeurs);

    const allEmails = [...new Set(
        [booking.primary_email, ...(guests || []).map(g => g.email)]
            .filter(Boolean)
            .map(e => e.toLowerCase().trim())
    )];

    await envoyerATous(allEmails, subject, html);

    console.log('trip-emails: trip confirmation email sent to', allEmails.length, 'people');
}

/** E-mail de relance d'une réservation en attente, prêt à envoyer : { from, to, subject, html }. */
async function messageRelance(booking) {
    await Promise.all([chargerSejours(), mails.chargerEmails()]);
    exigerEnvoi();

    const config = getTripConfig(booking.trip_id);
    const firstName = booking.primary_first_name || booking.first_name || 'there';
    const siteUrl = process.env.SITE_URL || 'https://makenaevents.com';
    const roomLabel = getRoomLabel(config, booking.room_type, false);
    const rv = { name: firstName, trip: config.brut.tripName, ref: booking.booking_ref || '' };
    const pricePerPerson = booking.price_per_person
        ? `$${(booking.price_per_person / 100).toLocaleString()}`
        : 'Contact us';
    const depositDisplay = `$${config.depositPerPerson} + $${config.depositFee.toFixed(2)} fee = $${(config.depositPerPerson + config.depositFee).toFixed(2)}`;

    const m = mails.emails().relance;
    const html = gab.page({ titre: mails.html(m.titre, rv, G), rangees: [
        gab.texte(mails.html(m.intro, rv, G)),
        gab.tableau('Your Trip Details', [['Room Type', roomLabel], ['Trip price / person', pricePerPerson], ['Deposit needed', depositDisplay, true], ['Travel Dates', config.dates]]),
        gab.texte(mails.html(m.urgence, rv, G)),
        gab.rangee(gab.bouton(`${siteUrl}/${config.brut.returnPage}`, mails.html(m.bouton, rv, G))),
    ], pied: mails.html(mails.emails().pied, {}, G) + lienPied(booking.primary_email) });

    const subject = mails.texte(mails.emails().relance.sujet, rv);
    return { from: process.env.TICKET_FROM_EMAIL, to: booking.primary_email, subject, html, ...(entetes(booking.primary_email) ? { headers: entetes(booking.primary_email) } : {}) };
}

async function sendAbandonedBookingEmail(booking) {
    const m = await messageRelance(booking);
    await envoyerUn(m.to, m.subject, m.html);
    console.log('trip-emails: abandoned booking reminder sent');
}

async function sendBalanceConfirmationEmail(supabase, bookingId) {
    await Promise.all([chargerSejours(), mails.chargerEmails()]);
    exigerEnvoi();

    const { data: booking } = await supabase
        .from('trip_bookings')
        .select('*')
        .eq('id', bookingId)
        .single();

    if (!booking) throw new Error('Trip booking not found: ' + bookingId);

    const config = getTripConfig(booking.trip_id);
    const bookingRef = booking.booking_ref;
    const sv = { trip: config.brut.tripName, ref: bookingRef, name: booking.primary_first_name || 'there' };

    const { data: guests } = await supabase
        .from('trip_booking_guests')
        .select('*')
        .eq('booking_id', bookingId)
        .order('guest_number');

    const roomLabel = getRoomLabel(config, booking.room_type, false);
    const totalPaid = (booking.price_per_person * booking.guest_count) / 100;

    const m = mails.emails().solde;
    const html = gab.page({ titre: mails.html(m.titre, sv, G), rangees: [
        gab.texte(mails.html(m.intro, sv, G)),
        gab.blocCode('Booking Reference', bookingRef || ''),
        gab.tableau('Booking Summary', [['Room Type', roomLabel], ['Destination', config.destination], ['Travel Dates', config.dates], ['Total Paid', '$' + totalPaid.toLocaleString(), true]]),
        gab.tableau('Your Group', voyageurs(guests)),
        blocWhatsapp('Stay Connected', config.whatsappBalanceText, config.brut.whatsappLink),
        gab.texte(`Thank you for trusting Makena Entertainment to curate this experience.<br><strong>${config.closingText} ${config.closingEmoji}</strong>`),
    ], pied: piedSejour() });

    const subject = mails.texte(mails.emails().solde.sujet, sv);

    const allEmails = [...new Set(
        [booking.primary_email, ...(guests || []).map(g => g.email)]
            .filter(Boolean)
            .map(e => e.toLowerCase().trim())
    )];

    await envoyerATous(allEmails, subject, html);

    console.log('trip-emails: balance confirmation email sent to', allEmails.length, 'people');
}

module.exports = {
    sendTripConfirmationEmail,
    sendAbandonedBookingEmail,
    messageRelance,
    sendBalanceConfirmationEmail
};
