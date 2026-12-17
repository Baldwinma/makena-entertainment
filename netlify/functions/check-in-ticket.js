const { getSupabase } = require('./lib/supabase');
const { requireRole } = require('./lib/admin-auth');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { bonneSoiree } = require('./lib/scan-soiree');
const { nomsSoirees, nomAffiche } = require('./lib/noms-soirees');
const { resoudreCode } = require('./lib/code-pass');

/** Réponse du scan avec le nom de soirée affiché sur le site (renommée dans l'admin), jamais le nom gardé à l'achat. */
async function nomActuel(billet, lu) {
    if (!billet) return billet;
    return { ...billet, event_name: nomAffiche(await nomsSoirees(), billet.ticket_id || (lu && lu.ticket_id), billet.event_name) };
}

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
    if (event.httpMethod !== 'POST') {
        return json(405, { error: 'Method not allowed' });
    }

    const admin = await requireRole(event, 'scan');
    if (!admin) {
        return json(401, { error: 'Admin login required.' });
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

    const lu = cleanCode(payload.ticket);
    const selectedEventName = String(payload.eventName || '').trim();
    const selectedEventId = String(payload.eventId || '').trim();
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

    const { data: ticket, error: lookupError } = await supabase
        .from('event_tickets')
        .select('ticket_code, ticket_id, event_name, holder_name, holder_email, status, checked_in, checked_in_at')
        .eq('ticket_code', code)
        .maybeSingle();

    if (lookupError) {
        console.error('Ticket lookup error:', lookupError);
        return json(500, { error: 'Unable to look up ticket.' });
    }

    if (!ticket) {
        return json(404, { status: 'not_found', error: 'Ticket not found.' });
    }

    if (selectedEventId) await chargerBilletsSite(); // soirées ajoutées dans l'admin (site_…)
    if (!bonneSoiree(ticket, { eventId: selectedEventId, eventName: selectedEventName })) {
        const noms = await nomsSoirees();
        return json(409, {
            status: 'wrong_event',
            error: `Wrong event ticket. This ticket is for ${nomAffiche(noms, ticket.ticket_id, ticket.event_name)}, not ${nomAffiche(noms, selectedEventId, selectedEventName)}.`,
            ticket: { ...ticket, event_name: nomAffiche(noms, ticket.ticket_id, ticket.event_name) }
        });
    }

    if (ticket.status !== 'valid') {
        return json(409, { status: ticket.status, error: 'Ticket is not valid.', ticket });
    }

    if (ticket.checked_in) {
        return json(409, { status: 'already_checked_in', error: 'Ticket has already been checked in.', ticket: await nomActuel(ticket, ticket) });
    }

    const checkedInAt = new Date().toISOString();
    const checkedInBy = admin.username || 'Makena admin';
    const { data: updatedTicket, error: updateError } = await supabase
        .from('event_tickets')
        .update({
            checked_in: true,
            checked_in_at: checkedInAt,
            checked_in_by: checkedInBy,
            updated_at: checkedInAt
        })
        .eq('ticket_code', code)
        .eq('checked_in', false)
        .select('ticket_code, event_name, holder_name, holder_email, status, checked_in, checked_in_at, checked_in_by')
        .maybeSingle();

    if (updateError) {
        console.error('Ticket check-in error:', updateError);
        return json(500, { error: 'Unable to check in ticket.' });
    }

    if (!updatedTicket) {
        // Un autre appareil a scanné ce billet entre la lecture et l'écriture.
        const { data: deja } = await supabase
            .from('event_tickets')
            .select('ticket_code, event_name, holder_name, holder_email, status, checked_in, checked_in_at, checked_in_by')
            .eq('ticket_code', code)
            .maybeSingle();
        return json(409, { status: 'already_checked_in', error: 'Ticket has already been checked in.', ticket: await nomActuel(deja || ticket, ticket) });
    }

    return json(200, {
        status: 'checked_in',
        message: 'Ticket checked in successfully.',
        ticket: await nomActuel(updatedTicket, ticket)
    });
};
