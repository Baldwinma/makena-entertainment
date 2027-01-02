const { getSupabase } = require('./lib/supabase');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { nomsSoirees, nomAffiche, nomRelease, quandActuel } = require('./lib/noms-soirees');
const codePass = require('./lib/code-pass');

function json(statusCode, body) {
    return {
        statusCode,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store'
        },
        body: JSON.stringify(body)
    };
}

function cleanCode(code) {
    return String(code || '').trim().toUpperCase();
}

const { getBaseUrl } = require('./lib/url-site');

exports.handler = async function(event) {
    if (event.httpMethod !== 'GET') {
        return json(405, { error: 'Method not allowed' });
    }
    // Codes de billet essayés en rafale depuis une même adresse : refusés (60 lectures / 10 min suffisent à un acheteur).
    if (tropDEnvois(event, 'billet-public', 60)) return REPONSE_429;

    const supabase = getSupabase();
    if (!supabase) {
        return json(500, { error: 'Supabase is not configured.' });
    }

    const ticketCode = cleanCode(event.queryStringParameters && event.queryStringParameters.ticket);
    if (!ticketCode) {
        return json(400, { error: 'Missing ticket code.' });
    }

    /* QR VIP (…-V) : le pass entier, avec ses soirées */
    if (codePass.estCodeVip(ticketCode)) {
        const { data: lignes, error: e } = await supabase
            .from('event_tickets')
            .select('ticket_code, ticket_id, event_name, event_date, event_time, event_location, holder_name, status, checked_in')
            .like('ticket_code', ticketCode + '%');
        if (e) { console.error('Public VIP ticket lookup error:', e); return json(500, { error: 'Unable to load ticket.' }); }
        const noms = await nomsSoirees();
        const pass = (lignes || []).filter(l => codePass.codeVip(l.ticket_code) === ticketCode).sort((a, b) => a.ticket_code.localeCompare(b.ticket_code));
        const [b] = codePass.regrouper(pass.map(quandActuel).map(l => ({ ...l, event_name: nomAffiche(noms, l.ticket_id, l.event_name) })), codePass.nomVip(noms));
        if (!b || b.status !== 'valid') return json(404, { error: 'Ticket not found.' });
        const baseUrl = getBaseUrl(event);
        return json(200, {
            ticket: {
                code: ticketCode, genre: 'vip', eventName: b.event_name, eventDate: b.event_date, eventLocation: b.event_location,
                holderName: b.holder_name || 'Guest', status: 'Valid',
                soirees: b.soirees.filter(x => x.status === 'valid').map(x => ({ name: x.event_name, date: x.event_date, checkedIn: Boolean(x.checked_in) })),
                qrImageUrl: `${baseUrl}/.netlify/functions/ticket-qr?ticket=${encodeURIComponent(ticketCode)}`,
                ticketPageUrl: `${baseUrl}/ticket?ticket=${encodeURIComponent(ticketCode)}`
            }
        });
    }

    const { data: ticket, error } = await supabase
        .from('event_tickets')
        .select('ticket_code, ticket_id, event_name, event_date, event_time, event_location, ticket_tier_id, ticket_tier_name, holder_name, status, checked_in, checked_in_at')
        .eq('ticket_code', ticketCode)
        .maybeSingle();

    if (error) {
        console.error('Public ticket lookup error:', error);
        return json(500, { error: 'Unable to load ticket.' });
    }

    if (!ticket || ticket.status !== 'valid') {
        return json(404, { error: 'Ticket not found.' });
    }

    const contentOverride = await require('./lib/contenu-soiree').lire(supabase, ticket);

    const baseUrl = getBaseUrl(event);

    const noms = await nomsSoirees(), quand = quandActuel(ticket); /* après la lecture des soirées de l'Admin */
    return json(200, {
        ticket: {
            code: ticket.ticket_code,
            genre: codePass.genre(ticket.ticket_code),
            eventName: nomAffiche(noms, ticket.ticket_id, ticket.event_name),
            eventDate: quand.event_date,
            eventTime: quand.event_time,
            eventLocation: (contentOverride && contentOverride.location) || quand.event_location,
            tierName: nomRelease(ticket.ticket_id, ticket.ticket_tier_id, ticket.ticket_tier_name),
            holderName: ticket.holder_name || 'Guest',
            status: ticket.checked_in ? 'Already Checked In' : 'Valid',
            checkedInAt: ticket.checked_in_at,
            qrImageUrl: `${baseUrl}/.netlify/functions/ticket-qr?ticket=${encodeURIComponent(ticket.ticket_code)}`,
            ticketPageUrl: `${baseUrl}/ticket?ticket=${encodeURIComponent(ticket.ticket_code)}`
        }
    });
};
