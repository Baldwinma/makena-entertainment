const { delai } = require('./lib/delais');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { fichesSoirees, photoSoiree } = require('./lib/soiree-mail');
const { nomsSoirees, avecNomsAffiches } = require('./lib/noms-soirees');
const QRCode = require('qrcode');
const { getSupabase } = require('./lib/supabase');
const mails = require('./lib/emails-site');
const codePass = require('./lib/code-pass');
const gab = require('./lib/gabarit-mail');

const G = 'color:inherit';

function json(statusCode, body) {
    return {
        statusCode,
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
    };
}

function cleanCode(code) {
    return String(code || '').trim().toUpperCase();
}

const { getBaseUrl } = require('./lib/url-site');

const { echapper: escapeHtml } = require('./lib/html');

const quand = t => [t.event_date, t.event_time, t.event_location].filter(Boolean).map(escapeHtml).join('<br>');
const nomCarte = html => `<p style="margin:0;${gab.TITRE};font-weight:700;font-size:19px;line-height:1.25">${html}</p>`;

function buildEmailHtml({ ticket, ticketPageUrl, qrImageUrl, photo = '' }) {
    const m = mails.emails().billet, v = { event: ticket.event_name, name: gab.prenom(ticket.holder_name) };
    const qui = [ticket.ticket_tier_name, gab.nomConnu(ticket.holder_name)].filter(Boolean).map(escapeHtml).join(' · ');
    const dates = quand(ticket);
    return gab.page({ titre: mails.html(m.titre, v, G), photo: m.photo ? photo : '', lien: ticketPageUrl, rangees: [
        gab.texte(mails.html(m.intro, v, G)),
        gab.rangee(gab.carte(nomCarte(escapeHtml(ticket.event_name))
            + (dates ? `<p style="margin:10px 0 0;font-size:16px;line-height:1.5">${dates}</p>` : '')
            + (qui ? `<p style="margin:10px 0 0;font-size:14px;line-height:1.5;color:${gab.C.clair}">${qui}</p>` : '')
            + gab.qr(qrImageUrl, 'QR code ' + ticket.ticket_code, ticket.ticket_code))),
        gab.rangee(gab.bouton(ticketPageUrl, mails.html(m.bouton, v, G))),
        gab.petit(mails.html(m.aide, v, G)),
    ], pied: mails.html(mails.emails().pied, v, G) });
}

/* Carte du pass (maquette QR B) : toute la carte à la couleur du pass, QR foncé de la même couleur sur fond blanc. */
const FONDS = {
    vip: { fond: '#D4AF37', image: 'linear-gradient(160deg,#F1DC8C 0%,#D4AF37 45%,#C9A227 70%,#E9CF73 100%)' },
    elite: { fond: '#FF8A1F', image: 'linear-gradient(160deg,#FF8A1F,#FF6A1F)', pastille: 'Elite' },
    trois: { fond: '#10B5B0', image: 'linear-gradient(160deg,#10B5B0,#0E9C98)', pastille: '3X' }
};

function buildBundleEmailHtml({ ticketData, holderName }) {
    const m = mails.emails().pass, v = { name: gab.prenom(holderName), count: ticketData.length };
    const cartes = ticketData.map((d) => {
        const { ticket, ticketPageUrl, qrImageUrl, photo } = d;
        const f = FONDS[ticket.genre];
        const meme = ticketData.filter(x => x.ticket.genre === ticket.genre && ticket.genre && ticket.genre !== 'vip');
        const rang = meme.length > 1 ? ` ${meme.indexOf(d) + 1}/${meme.length}` : '';
        const etiquette = f && f.pastille ? `<p style="margin:0 0 10px;font-size:14px;font-weight:700">${escapeHtml(f.pastille)}${rang}</p>` : '';
        const dates = quand(ticket);
        const soirees = Array.isArray(ticket.soirees) && ticket.soirees.length
            ? `<p style="margin:10px 0 0;font-size:16px;line-height:1.5"><strong>${ticket.soirees.length} parties · 1 QR code</strong><br>scanned once at each party</p><p style="margin:8px 0 0;font-size:14px;line-height:1.5">${ticket.soirees.map(x => escapeHtml(x.event_name)).join(' · ')}</p>`
            : '';
        const interieur = (photo && m.photo ? gab.image(photo, true) : '') + etiquette + nomCarte(escapeHtml(ticket.event_name))
            + (dates ? `<p style="margin:10px 0 0;font-size:16px;line-height:1.5">${dates}</p>` : '') + soirees
            + gab.qr(qrImageUrl, 'QR code ' + ticket.ticket_code, ticket.ticket_code);
        return gab.rangee(gab.carte(interieur, f ? { fond: f.fond, image: f.image, encre: gab.C.encre } : {}), '0 22px 12px')
            + gab.rangee(gab.bouton(ticketPageUrl, mails.html(m.bouton, v, G)), '0 22px 28px');
    });
    return gab.page({ titre: mails.html(m.titre, v, G), rangees: [gab.texte(mails.html(m.intro, v, G)), ...cartes, gab.petit(mails.html(m.fin, v, G))], pied: mails.html(mails.emails().pied, v, G) });
}

async function sendTicketEmail({ event, ticket, to, cle = null }) {
    await mails.chargerEmails();
    const baseUrl = getBaseUrl(event);
    const checkInUrl = `${baseUrl}/admin?ticket=${encodeURIComponent(ticket.ticket_code)}`;
    const ticketPageUrl = `${baseUrl}/ticket?ticket=${encodeURIComponent(ticket.ticket_code)}`;
    const qrImageUrl = `${baseUrl}/.netlify/functions/ticket-qr?ticket=${encodeURIComponent(ticket.ticket_code)}`;
    const qrPng = await QRCode.toBuffer(checkInUrl, {
        margin: 1,
        width: 320,
        color: { dark: codePass.couleurQr(ticket.ticket_code), light: '#FFFFFF' }
    });

    const photo = await photoSoiree((await fichesSoirees()).get(ticket.ticket_id));
    const response = await fetch('https://api.resend.com/emails', {
        signal: delai(),
        method: 'POST',
        headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
            /* même billet renvoyé (nouvel essai de Stripe) : le service d'envoi ne l'expédie pas deux fois */
            ...(cle ? { 'Idempotency-Key': cle } : {})
        },
        body: JSON.stringify({
            from: process.env.TICKET_FROM_EMAIL,
            to,
            subject: mails.texte(mails.emails().billet.sujet, { event: ticket.event_name, name: gab.prenom(ticket.holder_name) }),
            html: buildEmailHtml({ ticket, ticketPageUrl, qrImageUrl, photo }),
            attachments: [
                {
                    filename: `${ticket.ticket_code}.png`,
                    content: qrPng.toString('base64')
                }
            ]
        })
    });

    const data = await response.json();
    if (!response.ok) {
        const message = data && data.message ? data.message : 'Unable to send ticket email.';
        const error = new Error(message);
        error.status = response.status;
        error.responseData = data;
        throw error;
    }

    return data;
}

async function sendBundleTicketEmail({ event, tickets: lignes, to, cle = null, noms = null }) {
    await mails.chargerEmails();
    const baseUrl = getBaseUrl(event);
    /* VIP : ses soirées ne font qu'un billet et un QR (or) ; Elite / 3X : un QR par soirée (orange / cyan) */
    const tickets = codePass.regrouper(lignes, codePass.nomVip(noms));

    const ticketData = [], fiches = await fichesSoirees();
    for (const ticket of tickets) { /* dans l'ordre : pièces jointes et cartes suivent le billet */
        const checkInUrl = `${baseUrl}/admin?ticket=${encodeURIComponent(ticket.ticket_code)}`;
        const ticketPageUrl = `${baseUrl}/ticket?ticket=${encodeURIComponent(ticket.ticket_code)}`;
        const qrImageUrl = `${baseUrl}/.netlify/functions/ticket-qr?ticket=${encodeURIComponent(ticket.ticket_code)}`;
        const qrPng = await QRCode.toBuffer(checkInUrl, { margin: 1, width: 280, color: { dark: codePass.couleurQr(ticket.ticket_code), light: '#FFFFFF' } });
        ticketData.push({ ticket, ticketPageUrl, qrImageUrl, qrPng, photo: ticket.soirees ? '' : await photoSoiree(fiches.get(ticket.ticket_id)) });
    }

    const holderName = tickets[0] && tickets[0].holder_name;
    const attachments = ticketData.map(({ ticket, qrPng }) => ({
        filename: `${ticket.ticket_code}.png`,
        content: qrPng.toString('base64')
    }));

    const response = await fetch('https://api.resend.com/emails', {
        signal: delai(),
        method: 'POST',
        headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
            ...(cle ? { 'Idempotency-Key': cle } : {})
        },
        body: JSON.stringify({
            from: process.env.TICKET_FROM_EMAIL,
            to,
            subject: mails.texte(mails.emails().pass.sujet, { count: ticketData.length, name: gab.prenom(holderName) }),
            html: buildBundleEmailHtml({ ticketData, holderName }),
            attachments
        })
    });

    const data = await response.json();
    if (!response.ok) {
        const message = data && data.message ? data.message : 'Unable to send bundle ticket email.';
        const error = new Error(message);
        error.status = response.status;
        error.responseData = data;
        throw error;
    }

    return data;
}

exports.handler = async function(event) {
    if (event.httpMethod !== 'POST') {
        return json(405, { error: 'Method not allowed' });
    }
    if (tropDEnvois(event, 'billet-envoi', 5)) return REPONSE_429;

    if (!process.env.RESEND_API_KEY) {
        return json(500, { error: 'Email is not configured. Add RESEND_API_KEY to .env, then restart Netlify Dev.' });
    }

    if (!process.env.TICKET_FROM_EMAIL) {
        return json(500, { error: 'Ticket sender email is not configured. Add TICKET_FROM_EMAIL to your environment.' });
    }

    const supabase = getSupabase();
    if (!supabase) {
        return json(500, { error: 'Supabase is not configured.' });
    }

    let payload;
    try {
        payload = JSON.parse(event.body || '{}');
    } catch (error) {
        return json(400, { error: 'Invalid request body.' });
    }

    const to = String(payload.email || '').trim();
    const ticketCode = cleanCode(payload.ticketCode);

    if (!to || !to.includes('@')) {
        return json(400, { error: 'Enter a valid email address.' });
    }

    if (!ticketCode) {
        return json(400, { error: 'Missing ticket code.' });
    }

    /* QR VIP (…-V) : renvoie le pass entier (un QR), seulement à l'adresse de l'acheteur */
    if (codePass.estCodeVip(ticketCode)) {
        const { data: lignes, error: e } = await supabase
            .from('event_tickets')
            .select('ticket_code, ticket_id, event_name, event_date, event_time, event_location, ticket_tier_name, holder_name, holder_email, status, checked_in')
            .like('ticket_code', ticketCode + '%');
        if (e) { console.error('VIP email lookup error:', e); return json(500, { error: 'Unable to find ticket.' }); }
        const pass = (lignes || []).filter(l => codePass.codeVip(l.ticket_code) === ticketCode && l.status === 'valid').sort((a, b) => a.ticket_code.localeCompare(b.ticket_code));
        if (!pass.length) return json(404, { error: 'Ticket not found.' });
        if (!pass[0].holder_email || pass[0].holder_email.trim().toLowerCase() !== to.toLowerCase()) {
            return json(403, { error: 'Tickets can only be sent to the purchaser email address.' });
        }
        try {
            const noms = await nomsSoirees();
            const data = await sendBundleTicketEmail({ event, tickets: avecNomsAffiches(pass, noms), to, noms });
            return json(200, { message: 'Ticket email sent.', id: data.id });
        } catch (error) {
            console.error('Resend email error:', error.responseData || error);
            return json(500, { error: 'Unable to send ticket email. Please try again later.' });
        }
    }

    let { data: ticket, error: ticketError } = await supabase
        .from('event_tickets')
        .select('ticket_code, ticket_id, event_name, event_date, event_time, event_location, ticket_tier_id, ticket_tier_name, holder_name, holder_email, status, checked_in')
        .eq('ticket_code', ticketCode)
        .maybeSingle();

    if (ticketError) {
        console.error('Ticket email lookup error:', ticketError);
        return json(500, { error: 'Unable to find ticket.' });
    }

    if (!ticket) {
        return json(404, { error: 'Ticket not found.' });
    }

    if (ticket.status !== 'valid') {
        return json(409, { error: 'Ticket is not valid.' });
    }

    // Sans adresse d'acheteur connue, personne ne peut l'envoyer ici (sinon : envoi vers n'importe quelle adresse).
    if (!ticket.holder_email || ticket.holder_email.trim().toLowerCase() !== to.toLowerCase()) {
        return json(403, { error: 'Tickets can only be sent to the purchaser email address.' });
    }

    const contentOverride = await require('./lib/contenu-soiree').lire(supabase, ticket);

    if (contentOverride) {
        if (contentOverride.location) ticket = { ...ticket, event_location: contentOverride.location };
        if (contentOverride.description) ticket = { ...ticket, event_description: contentOverride.description };
    }

    ticket = avecNomsAffiches([ticket], await nomsSoirees())[0]; // nom affiché sur le site, après la lecture par nom du catalogue

    try {
        const data = await sendTicketEmail({ event, ticket, to });
        return json(200, {
            message: 'Ticket email sent.',
            id: data.id
        });
    } catch (error) {
        console.error('Resend email error:', error.responseData || error);
        return json(500, { error: 'Unable to send ticket email. Please try again later.' }); // détail du fournisseur : journal seulement
    }
};

module.exports.sendTicketEmail = sendTicketEmail;
module.exports.sendBundleTicketEmail = sendBundleTicketEmail;
