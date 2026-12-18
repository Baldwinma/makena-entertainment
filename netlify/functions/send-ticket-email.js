const { delai } = require('./lib/delais');
const { nomsSoirees, avecNomsAffiches } = require('./lib/noms-soirees');
const QRCode = require('qrcode');
const { getSupabase } = require('./lib/supabase');
const mails = require('./lib/emails-site');
const codePass = require('./lib/code-pass');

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

function buildEmailHtml({ ticket, ticketPageUrl, qrImageUrl }) {
    const details = [
        ticket.ticket_tier_name ? `<p style="margin: 0 0 6px;"><strong>Tier:</strong> ${escapeHtml(ticket.ticket_tier_name)}</p>` : '',
        ticket.event_date ? `<p style="margin: 0 0 6px;"><strong>Date:</strong> ${escapeHtml(ticket.event_date)}</p>` : '',
        ticket.event_time ? `<p style="margin: 0 0 6px;"><strong>Time:</strong> ${escapeHtml(ticket.event_time)}</p>` : '',
        ticket.event_location ? `<p style="margin: 0 0 6px;"><strong>Location:</strong> ${escapeHtml(ticket.event_location)}</p>` : ''
    ].join('');

    return `
        <div style="font-family: Arial, sans-serif; color: #111827; line-height: 1.5;">
            <h1 style="margin-bottom: 8px;">${mails.html(mails.emails().billet.titre, { event: ticket.event_name, name: ticket.holder_name || 'Guest' }, G)}</h1>
            <p style="margin-top: 0;">${mails.html(mails.emails().billet.intro, { event: ticket.event_name, name: ticket.holder_name || 'Guest' }, G)}</p>
            <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 18px; max-width: 520px;">
                <p style="margin: 0 0 6px;"><strong>Event:</strong> ${escapeHtml(ticket.event_name)}</p>
                ${details}
                <p style="margin: 0 0 6px;"><strong>Name:</strong> ${escapeHtml(ticket.holder_name || 'Guest')}</p>
                <p style="margin: 0 0 14px;"><strong>Ticket Code:</strong> ${escapeHtml(ticket.ticket_code)}</p>
                <img src="${qrImageUrl}" alt="Ticket QR Code" width="220" height="220" style="display: block; width: 220px; height: 220px; border: 1px solid #e5e7eb; border-radius: 10px;">
                <p style="font-size: 13px; color: #6b7280;">Open your ticket page here: <a href="${ticketPageUrl}">${ticketPageUrl}</a></p>
                <p style="font-size: 13px; color: #6b7280;">If the QR code does not display, open the ticket page above or use the attached <strong>${escapeHtml(ticket.ticket_code)}.png</strong>.</p>
                <p style="font-size: 13px; color: #6b7280;">${mails.html(mails.emails().billet.aide, {}, G)}</p>
                <p style="font-size: 13px; color: #6b7280;">You can also use this ticket code at the door: ${escapeHtml(ticket.ticket_code)}</p>
            </div>
        </div>
    `;
}

/* Carte du pass (maquette QR B) : toute la carte à la couleur du pass, QR foncé de la même couleur sur fond blanc. */
const FONDS = {
    vip: { fond: '#D4AF37', image: 'linear-gradient(160deg,#F1DC8C 0%,#D4AF37 45%,#C9A227 70%,#E9CF73 100%)' },
    elite: { fond: '#FF8A1F', image: 'linear-gradient(160deg,#FF8A1F,#FF6A1F)', pastille: 'Elite' },
    trois: { fond: '#10B5B0', image: 'linear-gradient(160deg,#10B5B0,#0E9C98)', pastille: '3X' }
};

function buildBundleEmailHtml({ ticketData, holderName }) {
    const ticketBlocks = ticketData.map(({ ticket, ticketPageUrl, qrImageUrl }, i) => {
        const f = FONDS[ticket.genre];
        const carte = f ? `background-color: ${f.fond}; background-image: ${f.image}; color: #1A1410; border: 0;` : 'border: 1px solid #e5e7eb;';
        const meme = ticketData.filter(d => d.ticket.genre === ticket.genre && ticket.genre && ticket.genre !== 'vip');
        const rang = meme.length > 1 ? `<span style="float: right; font-size: 13px;">${meme.indexOf(ticketData[i]) + 1}/${meme.length}</span>` : '';
        const soirees = Array.isArray(ticket.soirees) && ticket.soirees.length
            ? `<p style="margin: 0 0 4px; font-size: 14px;"><strong>${ticket.soirees.length} parties · 1 QR code</strong><br>scanned once at each party</p><p style="margin: 0 0 12px; font-size: 13px;">${ticket.soirees.map(x => escapeHtml(x.event_name)).join(' · ')}</p>`
            : '';
        return `
        <div style="${carte} border-radius: 18px; padding: 18px; max-width: 520px; margin-bottom: 24px;">
            ${f && ticket.genre !== 'vip' ? `<p style="margin: 0 0 10px; font-size: 13px;">${rang}<span style="display: inline-block; border: 1.5px solid #1A1410; border-radius: 999px; padding: 2px 10px;">${escapeHtml(f.pastille)}</span></p>` : ''}
            <h3 style="margin: 0 0 6px; font-size: 20px;">${escapeHtml(ticket.event_name)}</h3>
            ${ticket.event_date ? `<p style="margin: 0 0 4px; font-size: 14px;"><strong>Date:</strong> ${escapeHtml(ticket.event_date)}</p>` : ''}
            ${ticket.event_time ? `<p style="margin: 0 0 4px; font-size: 14px;"><strong>Time:</strong> ${escapeHtml(ticket.event_time)}</p>` : ''}
            ${ticket.event_location ? `<p style="margin: 0 0 4px; font-size: 14px;"><strong>Location:</strong> ${escapeHtml(ticket.event_location)}</p>` : ''}
            ${soirees}
            <div style="background: #ffffff; border-radius: 14px; padding: 10px; width: 180px; margin: 10px auto;"><img src="${qrImageUrl}" alt="QR Code for ${escapeHtml(ticket.event_name)}" width="180" height="180" style="display: block; width: 180px; height: 180px;"></div>
            <p style="margin: 0 0 8px; font-size: 14px; text-align: center; font-family: monospace;"><strong>${escapeHtml(ticket.ticket_code)}</strong></p>
            <p style="font-size: 12px; margin: 0;">View ticket: <a href="${ticketPageUrl}" style="color: inherit;">${ticketPageUrl}</a></p>
        </div>
    `;
    }).join('');

    return `
        <div style="font-family: Arial, sans-serif; color: #111827; line-height: 1.5;">
            <h1 style="margin-bottom: 4px;">${mails.html(mails.emails().pass.titre, { name: holderName || 'there', count: ticketData.length }, G)}</h1>
            <p style="margin-top: 0; margin-bottom: 24px;">${mails.html(mails.emails().pass.intro, { name: holderName || 'there', count: ticketData.length }, G)}</p>
            ${ticketBlocks}
            <p style="font-size: 13px; color: #6b7280;">${mails.html(mails.emails().pass.fin, {}, G)}</p>
        </div>
    `;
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
            subject: mails.texte(mails.emails().billet.sujet, { event: ticket.event_name, name: ticket.holder_name || 'Guest' }),
            html: buildEmailHtml({ ticket, ticketPageUrl, qrImageUrl }),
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

    const ticketData = [];
    for (const ticket of tickets) { /* dans l'ordre : pièces jointes et cartes suivent le billet */
        const checkInUrl = `${baseUrl}/admin?ticket=${encodeURIComponent(ticket.ticket_code)}`;
        const ticketPageUrl = `${baseUrl}/ticket?ticket=${encodeURIComponent(ticket.ticket_code)}`;
        const qrImageUrl = `${baseUrl}/.netlify/functions/ticket-qr?ticket=${encodeURIComponent(ticket.ticket_code)}`;
        const qrPng = await QRCode.toBuffer(checkInUrl, { margin: 1, width: 280, color: { dark: codePass.couleurQr(ticket.ticket_code), light: '#FFFFFF' } });
        ticketData.push({ ticket, ticketPageUrl, qrImageUrl, qrPng });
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
            subject: mails.texte(mails.emails().pass.sujet, { count: ticketData.length, name: (tickets[0] && tickets[0].holder_name) || 'there' }),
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

    const { data: contentOverride } = await supabase
        .from('event_content_overrides')
        .select('location, description')
        .eq('event_name', ticket.event_name)
        .maybeSingle();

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
