const { delai } = require('./delais');
// Textes et chiffres des séjours : lib/trips.js (valeurs du code + écran « Séjours » de l'admin).
const { configEmail, chargerSejours } = require('./trips');
const mails = require('./emails-site');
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

    const guestRows = (guests || []).map((g, i) =>
        `<tr style="border-bottom:1px solid #2a2a2a">
            <td style="padding:10px 12px;color:#aaa;font-size:13px">Guest ${i + 1}${i === 0 ? ' (You)' : ''}</td>
            <td style="padding:10px 12px;color:#fff;font-size:13px">${mails.echapper(g.first_name)}${g.last_name ? ' ' + mails.echapper(g.last_name) : ''}</td>
            <td style="padding:10px 12px;color:#aaa;font-size:13px">${mails.echapper(g.email)}</td>
        </tr>`
    ).join('');

    const roommateRow = isRoommate
        ? `<tr>
            <td style="padding:10px 12px;color:#aaa;font-size:13px">Roommate(s)</td>
            <td colspan="2" style="padding:10px 12px;color:rgba(134,239,172,0.7);font-size:13px;font-style:italic">To be matched by Makena — we'll introduce you before the trip</td>
           </tr>`
        : '';

    const heroEmoji   = isRoommate ? '🤝' : '🎉';
    const modele      = mails.emails()[totalite ? 'solde' : (isRoommate ? 'colocation' : 'acompte')];
    const valeurs     = { trip: config.brut.tripName, ref: booking.booking_ref, name: booking.primary_first_name || 'there' };
    const heroTitle   = mails.html(modele.titre, valeurs);
    const heroSubtext = mails.html(modele.intro, valeurs);

    const whatsappSubtext = isRoommate ? config.whatsappRoommateText : config.whatsappConfirmText;

    const legalText = totalite
        ? `<strong style="color:rgba(251,191,36,0.9)">Reminder:</strong> Your ${payeTexte} payment is <strong>non-refundable and non-transferable</strong>. Your trip is paid in full: no balance is due. Flights are not included. Keep your booking reference <strong style="color:#fff">${bookingRef}</strong> for your records.`
        : isRoommate
        ? `<strong style="color:rgba(251,191,36,0.9)">Reminder:</strong> Your ${payeTexte} deposit is <strong>non-refundable and non-transferable</strong>. Makena will match you with compatible roommate(s) — if no match is possible we will contact you directly. The remaining balance will be communicated closer to the travel date. Flights not included. Keep your reference <strong style="color:#fff">${bookingRef}</strong> for your records.`
        : `<strong style="color:rgba(251,191,36,0.9)">Reminder:</strong> Your $${(depositPerPerson * booking.guest_count).toFixed(0)} deposit is <strong>non-refundable and non-transferable</strong>. The remaining balance will be communicated by Makena Entertainment closer to the travel date. Flights are not included. Keep your booking reference <strong style="color:#fff">${bookingRef}</strong> for your records.`;

    const whatsappBlock = config.whatsappLink
        ? `<div style="background:linear-gradient(135deg,#0b2a1a,#0a1612);border:1px solid rgba(134,239,172,0.2);border-radius:14px;padding:24px;text-align:center;margin-bottom:16px">
    <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#86EFA9;margin-bottom:10px">Next Step</div>
    <p style="color:rgba(255,255,255,0.65);font-size:13px;margin:0 0 18px;line-height:1.65">${whatsappSubtext}</p>
    <a href="${config.whatsappLink}"
       style="display:inline-block;background:#86EFA9;color:#060d07;font-size:14px;font-weight:800;padding:13px 28px;border-radius:10px;text-decoration:none">
      Join the WhatsApp Group
    </a>
  </div>`
        : `<div style="background:linear-gradient(135deg,#0b2a1a,#0a1612);border:1px solid rgba(134,239,172,0.2);border-radius:14px;padding:24px;text-align:center;margin-bottom:16px">
    <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#86EFA9;margin-bottom:10px">What's Next</div>
    <p style="color:rgba(255,255,255,0.65);font-size:13px;margin:0;line-height:1.65">${whatsappSubtext}</p>
  </div>`;

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <style>
    :root { color-scheme: light dark; }
    body { background-color: #0a0a0a !important; color: #ffffff !important; }
    @media (prefers-color-scheme: dark) {
      body { background-color: #0a0a0a !important; color: #ffffff !important; }
      .email-outer { background-color: #0a0a0a !important; }
    }
    @media (prefers-color-scheme: light) {
      body { background-color: #0a0a0a !important; color: #ffffff !important; }
      .email-outer { background-color: #0a0a0a !important; }
    }
  </style>
</head>
<body bgcolor="#0a0a0a" style="margin:0;padding:0;background:#0a0a0a;background-color:#0a0a0a;font-family:'Helvetica Neue',Arial,sans-serif">
<div class="email-outer" style="background-color:#0a0a0a">
<div style="max-width:580px;margin:0 auto;padding:32px 16px 48px">

  <!-- Logo / brand -->
  <div style="text-align:center;margin-bottom:32px">
    <span style="font-size:22px;font-weight:900;color:#86EFA9;letter-spacing:-0.5px">MAKENA</span>
    <span style="font-size:22px;font-weight:300;color:#fff;letter-spacing:-0.5px"> ENTERTAINMENT</span>
  </div>

  <!-- Hero -->
  <div style="background:linear-gradient(135deg,#0b2a1a,#0a1612);border:1px solid rgba(134,239,172,0.2);border-radius:16px;padding:32px 28px;text-align:center;margin-bottom:24px">
    <div style="font-size:36px;margin-bottom:12px">${heroEmoji}</div>
    <h1 style="color:#86EFA9;font-size:22px;font-weight:800;margin:0 0 8px">${heroTitle}</h1>
    <p style="color:rgba(255,255,255,0.6);font-size:14px;margin:0 0 20px;line-height:1.6">${heroSubtext}</p>
    <div style="display:inline-block;background:rgba(134,239,172,0.1);border:1px solid rgba(134,239,172,0.3);border-radius:10px;padding:10px 24px">
      <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:rgba(134,239,172,0.7);margin-bottom:4px">Booking Reference</div>
      <div style="font-size:20px;font-weight:900;color:#86EFA9;letter-spacing:0.08em">${bookingRef}</div>
    </div>
  </div>

  <!-- Booking details -->
  <div style="background:#141414;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:24px 24px 8px;margin-bottom:16px">
    <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#86EFA9;margin-bottom:16px">Booking Details</div>
    <table style="width:100%;border-collapse:collapse">
      <tr style="border-bottom:1px solid #222">
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Room Type</td>
        <td style="padding:10px 0;color:#fff;font-size:13px;text-align:right;font-weight:600">${roomLabel}</td>
      </tr>
      <tr style="border-bottom:1px solid #222">
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Destination</td>
        <td style="padding:10px 0;color:#fff;font-size:13px;text-align:right;font-weight:600">${config.destination}</td>
      </tr>
      <tr style="border-bottom:1px solid #222">
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Accommodation</td>
        <td style="padding:10px 0;color:#fff;font-size:13px;text-align:right;font-weight:600">${config.resort}</td>
      </tr>
      <tr style="border-bottom:1px solid #222">
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Travel Dates</td>
        <td style="padding:10px 0;color:#fff;font-size:13px;text-align:right;font-weight:600">${config.dates}</td>
      </tr>
      <tr style="border-bottom:1px solid #222">
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">${totalite ? 'Paid in full' : 'Deposit paid'}</td>
        <td style="padding:10px 0;color:#86EFA9;font-size:13px;text-align:right;font-weight:800">${payeTexte}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Trip price / person</td>
        <td style="padding:10px 0;color:#fff;font-size:13px;text-align:right;font-weight:600">$${(booking.price_per_person / 100).toLocaleString()}</td>
      </tr>
    </table>
  </div>

  <!-- Guest / roommate section -->
  <div style="background:#141414;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:24px 24px 8px;margin-bottom:16px">
    <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#86EFA9;margin-bottom:16px">${isRoommate ? 'Your Booking' : 'Your Group'}</div>
    <table style="width:100%;border-collapse:collapse">
      <thead>
        <tr style="border-bottom:1px solid #2a2a2a">
          <th style="padding:6px 12px 10px;color:rgba(255,255,255,0.35);font-size:11px;font-weight:600;text-align:left">Role</th>
          <th style="padding:6px 12px 10px;color:rgba(255,255,255,0.35);font-size:11px;font-weight:600;text-align:left">Name</th>
          <th style="padding:6px 12px 10px;color:rgba(255,255,255,0.35);font-size:11px;font-weight:600;text-align:left">Email</th>
        </tr>
      </thead>
      <tbody>${guestRows}${roommateRow}</tbody>
    </table>
  </div>

  ${whatsappBlock}

  <!-- Legal reminder -->
  <div style="background:rgba(251,191,36,0.06);border:1px solid rgba(251,191,36,0.2);border-radius:10px;padding:16px 18px;margin-bottom:24px">
    <p style="color:rgba(255,255,255,0.5);font-size:11px;line-height:1.7;margin:0">${legalText}</p>
  </div>

  <!-- Footer -->
  <div style="text-align:center;color:rgba(255,255,255,0.2);font-size:11px;line-height:1.8">
    <p style="margin:0">${mails.html(mails.emails().pied)}</p>
    <p style="margin:4px 0 0">Questions? Message us on WhatsApp or reply to this email.</p>
  </div>

</div>
</div>
</body>
</html>`;

    const subject = mails.texte(modele.sujet, valeurs);

    const allEmails = [...new Set(
        [booking.primary_email, ...(guests || []).map(g => g.email)]
            .filter(Boolean)
            .map(e => e.toLowerCase().trim())
    )];

    await envoyerATous(allEmails, subject, html);

    console.log('trip-emails: trip confirmation email sent to', allEmails.join(', '));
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

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <style>
    :root { color-scheme: light dark; }
    body { background-color: #0a0a0a !important; color: #ffffff !important; }
    @media (prefers-color-scheme: dark) {
      body { background-color: #0a0a0a !important; color: #ffffff !important; }
      .email-outer { background-color: #0a0a0a !important; }
    }
    @media (prefers-color-scheme: light) {
      body { background-color: #0a0a0a !important; color: #ffffff !important; }
      .email-outer { background-color: #0a0a0a !important; }
    }
  </style>
</head>
<body bgcolor="#0a0a0a" style="margin:0;padding:0;background:#0a0a0a;background-color:#0a0a0a;font-family:'Helvetica Neue',Arial,sans-serif">
<div class="email-outer" style="background-color:#0a0a0a">
<div style="max-width:580px;margin:0 auto;padding:32px 16px 48px">

  <!-- Logo / brand -->
  <div style="text-align:center;margin-bottom:32px">
    <span style="font-size:22px;font-weight:900;color:#86EFA9;letter-spacing:-0.5px">MAKENA</span>
    <span style="font-size:22px;font-weight:300;color:#fff;letter-spacing:-0.5px"> ENTERTAINMENT</span>
  </div>

  <!-- Hero -->
  <div style="background:linear-gradient(135deg,#0b2a1a,#0a1612);border:1px solid rgba(134,239,172,0.2);border-radius:16px;padding:32px 28px;text-align:center;margin-bottom:24px">
    <div style="font-size:36px;margin-bottom:12px">👀</div>
    <h1 style="color:#86EFA9;font-size:22px;font-weight:800;margin:0 0 12px">${mails.html(mails.emails().relance.titre, rv)}</h1>
    <p style="color:rgba(255,255,255,0.65);font-size:14px;margin:0;line-height:1.65">${mails.html(mails.emails().relance.intro, rv)}</p>
  </div>

  <!-- Details card -->
  <div style="background:#141414;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:24px 24px 8px;margin-bottom:16px">
    <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#86EFA9;margin-bottom:16px">Your Trip Details</div>
    <table style="width:100%;border-collapse:collapse">
      <tr style="border-bottom:1px solid #222">
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Room Type</td>
        <td style="padding:10px 0;color:#fff;font-size:13px;text-align:right;font-weight:600">${roomLabel}</td>
      </tr>
      <tr style="border-bottom:1px solid #222">
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Trip price / person</td>
        <td style="padding:10px 0;color:#fff;font-size:13px;text-align:right;font-weight:600">${pricePerPerson}</td>
      </tr>
      <tr style="border-bottom:1px solid #222">
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Deposit needed</td>
        <td style="padding:10px 0;color:#86EFA9;font-size:13px;text-align:right;font-weight:800">${depositDisplay}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Travel Dates</td>
        <td style="padding:10px 0;color:#fff;font-size:13px;text-align:right;font-weight:600">${config.dates}</td>
      </tr>
    </table>
  </div>

  <!-- Urgency note -->
  <div style="background:rgba(251,191,36,0.06);border:1px solid rgba(251,191,36,0.2);border-radius:10px;padding:16px 18px;margin-bottom:24px">
    <p style="color:rgba(255,255,255,0.65);font-size:13px;line-height:1.7;margin:0">
      ${mails.html(mails.emails().relance.urgence, rv, 'color:rgba(251,191,36,0.9)')}
    </p>
  </div>

  <!-- Primary CTA -->
  <div style="text-align:center;margin-bottom:16px">
    <a href="${siteUrl}/${config.returnPage}"
       style="display:inline-block;background:#86EFA9;color:#060d07;font-size:15px;font-weight:800;padding:15px 36px;border-radius:10px;text-decoration:none;letter-spacing:-0.2px">
      ${mails.html(mails.emails().relance.bouton, rv)}
    </a>
  </div>

  <!-- Footer -->
  <div style="text-align:center;color:rgba(255,255,255,0.2);font-size:11px;line-height:1.8">
    <p style="margin:0">${mails.html(mails.emails().pied)}</p>
  </div>

</div>
</div>
</body>
</html>`;

    const subject = mails.texte(mails.emails().relance.sujet, rv);
    return { from: process.env.TICKET_FROM_EMAIL, to: booking.primary_email, subject, html };
}

async function sendAbandonedBookingEmail(booking) {
    const m = await messageRelance(booking);
    await envoyerUn(m.to, m.subject, m.html);
    console.log('trip-emails: abandoned booking reminder sent to', m.to);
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

    const guestRows = (guests || []).map((g, i) =>
        `<tr style="border-bottom:1px solid #2a2a2a">
            <td style="padding:10px 12px;color:#aaa;font-size:13px">Guest ${i + 1}${i === 0 ? ' (You)' : ''}</td>
            <td style="padding:10px 12px;color:#fff;font-size:13px">${mails.echapper(g.first_name)}${g.last_name ? ' ' + mails.echapper(g.last_name) : ''}</td>
            <td style="padding:10px 12px;color:#aaa;font-size:13px">${mails.echapper(g.email)}</td>
        </tr>`
    ).join('');

    const whatsappBlock = config.whatsappLink
        ? `<div style="background:linear-gradient(135deg,#0b2a1a,#0a1612);border:1px solid rgba(134,239,172,0.2);border-radius:14px;padding:24px;text-align:center;margin-bottom:16px">
    <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#86EFA9;margin-bottom:10px">Stay Connected</div>
    <p style="color:rgba(255,255,255,0.65);font-size:13px;margin:0 0 18px;line-height:1.65">${config.whatsappBalanceText}</p>
    <a href="${config.whatsappLink}"
       style="display:inline-block;background:#86EFA9;color:#060d07;font-size:14px;font-weight:800;padding:13px 28px;border-radius:10px;text-decoration:none">
      Join the WhatsApp Group
    </a>
  </div>`
        : `<div style="background:linear-gradient(135deg,#0b2a1a,#0a1612);border:1px solid rgba(134,239,172,0.2);border-radius:14px;padding:24px;text-align:center;margin-bottom:16px">
    <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#86EFA9;margin-bottom:10px">Stay Connected</div>
    <p style="color:rgba(255,255,255,0.65);font-size:13px;margin:0;line-height:1.65">${config.whatsappBalanceText}</p>
  </div>`;

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <style>
    :root { color-scheme: light dark; }
    body { background-color: #0a0a0a !important; color: #ffffff !important; }
    @media (prefers-color-scheme: dark) {
      body { background-color: #0a0a0a !important; }
      .email-outer { background-color: #0a0a0a !important; }
    }
    @media (prefers-color-scheme: light) {
      body { background-color: #0a0a0a !important; }
      .email-outer { background-color: #0a0a0a !important; }
    }
  </style>
</head>
<body bgcolor="#0a0a0a" style="margin:0;padding:0;background:#0a0a0a;font-family:'Helvetica Neue',Arial,sans-serif">
<div class="email-outer" style="background-color:#0a0a0a">
<div style="max-width:580px;margin:0 auto;padding:32px 16px 48px">

  <!-- Logo -->
  <div style="text-align:center;margin-bottom:32px">
    <span style="font-size:22px;font-weight:900;color:#86EFA9;letter-spacing:-0.5px">MAKENA</span>
    <span style="font-size:22px;font-weight:300;color:#fff;letter-spacing:-0.5px"> ENTERTAINMENT</span>
  </div>

  <!-- Hero -->
  <div style="background:linear-gradient(135deg,#0b2a1a,#0a1612);border:1px solid rgba(134,239,172,0.25);border-radius:16px;padding:32px 28px;text-align:center;margin-bottom:24px">
    <div style="font-size:40px;margin-bottom:12px">🎊</div>
    <h1 style="color:#86EFA9;font-size:24px;font-weight:900;margin:0 0 10px;letter-spacing:-0.5px">${mails.html(mails.emails().solde.titre, sv)}</h1>
    <p style="color:rgba(255,255,255,0.65);font-size:14px;margin:0 0 22px;line-height:1.65">
      ${mails.html(mails.emails().solde.intro, sv)}
    </p>
    <div style="display:inline-block;background:rgba(134,239,172,0.1);border:1px solid rgba(134,239,172,0.3);border-radius:10px;padding:10px 24px">
      <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:rgba(134,239,172,0.7);margin-bottom:4px">Booking Reference</div>
      <div style="font-size:20px;font-weight:900;color:#86EFA9;letter-spacing:0.08em">${bookingRef}</div>
    </div>
  </div>

  <!-- Booking summary -->
  <div style="background:#141414;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:24px 24px 8px;margin-bottom:16px">
    <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#86EFA9;margin-bottom:16px">Booking Summary</div>
    <table style="width:100%;border-collapse:collapse">
      <tr style="border-bottom:1px solid #222">
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Room Type</td>
        <td style="padding:10px 0;color:#fff;font-size:13px;text-align:right;font-weight:600">${roomLabel}</td>
      </tr>
      <tr style="border-bottom:1px solid #222">
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Destination</td>
        <td style="padding:10px 0;color:#fff;font-size:13px;text-align:right;font-weight:600">${config.destination}</td>
      </tr>
      <tr style="border-bottom:1px solid #222">
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Travel Dates</td>
        <td style="padding:10px 0;color:#fff;font-size:13px;text-align:right;font-weight:600">${config.dates}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;color:rgba(255,255,255,0.45);font-size:13px">Total Paid</td>
        <td style="padding:10px 0;color:#86EFA9;font-size:14px;text-align:right;font-weight:900">$${totalPaid.toLocaleString()}</td>
      </tr>
    </table>
  </div>

  <!-- Guest list -->
  <div style="background:#141414;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:24px 24px 8px;margin-bottom:16px">
    <div style="font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#86EFA9;margin-bottom:16px">Your Group</div>
    <table style="width:100%;border-collapse:collapse">
      <thead>
        <tr style="border-bottom:1px solid #2a2a2a">
          <th style="padding:6px 12px 10px;color:rgba(255,255,255,0.35);font-size:11px;font-weight:600;text-align:left">Role</th>
          <th style="padding:6px 12px 10px;color:rgba(255,255,255,0.35);font-size:11px;font-weight:600;text-align:left">Name</th>
          <th style="padding:6px 12px 10px;color:rgba(255,255,255,0.35);font-size:11px;font-weight:600;text-align:left">Email</th>
        </tr>
      </thead>
      <tbody>${guestRows}</tbody>
    </table>
  </div>

  ${whatsappBlock}

  <!-- Thank you note -->
  <div style="background:rgba(134,239,172,0.05);border:1px solid rgba(134,239,172,0.15);border-radius:10px;padding:18px 20px;margin-bottom:24px;text-align:center">
    <p style="color:rgba(255,255,255,0.7);font-size:13px;line-height:1.75;margin:0">
      Thank you for trusting Makena Entertainment to curate this experience.<br>
      We've put everything into making this trip unforgettable — and it's going to be exactly that.<br>
      <strong style="color:#86EFA9">${config.closingText} ${config.closingEmoji}</strong>
    </p>
  </div>

  <!-- Footer -->
  <div style="text-align:center;color:rgba(255,255,255,0.2);font-size:11px;line-height:1.8">
    <p style="margin:0">${mails.html(mails.emails().pied)}</p>
    <p style="margin:4px 0 0">Questions? Message us on WhatsApp or reply to this email.</p>
  </div>

</div>
</div>
</body>
</html>`;

    const subject = mails.texte(mails.emails().solde.sujet, sv);

    const allEmails = [...new Set(
        [booking.primary_email, ...(guests || []).map(g => g.email)]
            .filter(Boolean)
            .map(e => e.toLowerCase().trim())
    )];

    await envoyerATous(allEmails, subject, html);

    console.log('trip-emails: balance confirmation email sent to', allEmails.join(', '));
}

module.exports = {
    sendTripConfirmationEmail,
    sendAbandonedBookingEmail,
    messageRelance,
    sendBalanceConfirmationEmail
};
