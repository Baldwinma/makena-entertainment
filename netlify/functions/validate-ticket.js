const { getSupabase } = require('./lib/supabase');
const { requireRole } = require('./lib/admin-auth');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { bonneSoiree } = require('./lib/scan-soiree');
const { nomsSoirees, nomAffiche } = require('./lib/noms-soirees');
const { resoudreCode } = require('./lib/code-pass');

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

exports.handler = async function(event) {
    if (event.httpMethod !== 'GET') {
        return json(405, { error: 'Method not allowed' });
    }

    if (!await requireRole(event, 'scan')) {
        return json(401, { error: 'Admin login required.' });
    }

    const supabase = getSupabase();
    if (!supabase) {
        return json(500, { error: 'Supabase is not configured.' });
    }

    const params = event.queryStringParameters || {};
    const lu = cleanCode(params.ticket);
    const selectedEventName = String(params.eventName || '').trim();
    const selectedEventId = String(params.eventId || '').trim();
    if (!lu) {
        return json(400, { error: 'Missing ticket code.' });
    }

    /* QR VIP (…-V) : une seule image pour toutes les soirées → la ligne de la soirée choisie */
    let code;
    try {
        if (selectedEventId) await chargerBilletsSite();
        code = await resoudreCode(supabase, lu, { eventId: selectedEventId, eventName: selectedEventName }, bonneSoiree);
    } catch (e) {
        console.error('VIP code lookup error:', e);
        return json(500, { error: 'Unable to look up ticket.' });
    }

    const { data, error } = await supabase
        .from('event_tickets')
        .select(`
            ticket_code,
            ticket_id,
            event_name,
            holder_name,
            holder_email,
            status,
            checked_in,
            checked_in_at,
            checked_in_by,
            event_orders (
                stripe_session_id,
                amount_total,
                currency,
                payment_status,
                purchased_at
            )
        `)
        .eq('ticket_code', code)
        .maybeSingle();

    if (error) {
        console.error('Ticket validation error:', error);
        return json(500, { error: 'Unable to validate ticket.' });
    }

    if (!data) {
        return json(404, { valid: false, status: 'not_found', message: 'Ticket not found.' });
    }

    if (selectedEventId) await chargerBilletsSite(); // soirées ajoutées dans l'admin (site_…)
    if (!bonneSoiree(data, { eventId: selectedEventId, eventName: selectedEventName })) {
        const noms = await nomsSoirees();
        return json(409, {
            valid: false,
            status: 'wrong_event',
            message: `Wrong event ticket. This ticket is for ${nomAffiche(noms, data.ticket_id, data.event_name)}, not ${nomAffiche(noms, selectedEventId, selectedEventName)}.`,
            ticket: { ...data, event_name: nomAffiche(noms, data.ticket_id, data.event_name) }
        });
    }

    return json(200, {
        valid: data.status === 'valid',
        status: data.checked_in ? 'already_checked_in' : data.status,
        ticket: { ...data, event_name: nomAffiche(await nomsSoirees(), data.ticket_id, data.event_name) } // nom affiché sur le site
    });
};
