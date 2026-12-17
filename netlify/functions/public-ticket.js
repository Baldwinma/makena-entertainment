const { getSupabase } = require('./lib/supabase');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { nomsSoirees, nomAffiche, nomRelease } = require('./lib/noms-soirees');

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

    const { data: contentOverride } = await supabase
        .from('event_content_overrides')
        .select('location, description')
        .eq('event_name', ticket.event_name)
        .maybeSingle();

    const baseUrl = getBaseUrl(event);

    return json(200, {
        ticket: {
            code: ticket.ticket_code,
            eventName: nomAffiche(await nomsSoirees(), ticket.ticket_id, ticket.event_name),
            eventDate: ticket.event_date,
            eventTime: ticket.event_time,
            eventLocation: (contentOverride && contentOverride.location) || ticket.event_location,
            tierName: nomRelease(ticket.ticket_id, ticket.ticket_tier_id, ticket.ticket_tier_name),
            holderName: ticket.holder_name || 'Guest',
            status: ticket.checked_in ? 'Already Checked In' : 'Valid',
            checkedInAt: ticket.checked_in_at,
            qrImageUrl: `${baseUrl}/.netlify/functions/ticket-qr?ticket=${encodeURIComponent(ticket.ticket_code)}`,
            ticketPageUrl: `${baseUrl}/ticket?ticket=${encodeURIComponent(ticket.ticket_code)}`
        }
    });
};
