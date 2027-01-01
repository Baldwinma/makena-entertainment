const { getSupabase } = require('./lib/supabase');
const { requireRole } = require('./lib/admin-auth');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { bonneSoiree } = require('./lib/scan-soiree');
const { nomsSoirees, nomAffiche } = require('./lib/noms-soirees');
const { resoudreCode, estCodeVip } = require('./lib/code-pass');
const { toutesLignes } = require('./lib/lignes');

const RECOUVREMENT_MS = 15000; /* horloges des serveurs un peu décalées : on relit un peu plus loin, jamais un trou */
const REPRISE_MAX_MS = 24 * 3600000;
const RENDUS = 'ticket_code, event_name, holder_name, holder_email, status, checked_in, checked_in_at, checked_in_by';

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

/** Billets de la soirée, ou seulement ceux qui ont changé depuis `depuis` : chaque porte suit les entrées des autres.
 *  Lu toutes les 5 secondes pendant le scan, cela garde aussi cette fonction réveillée. */
async function miseAJour(event) {
    if (!await requireRole(event, 'scan')) return json(401, { error: 'Admin login required.' });
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Supabase is not configured.' });
    const { eventId, depuis } = event.queryStringParameters || {};
    if (!eventId) return json(400, { error: 'Missing event.' });
    const a = new Date().toISOString(), t = Date.parse(depuis || '');
    try {
        const billets = await toutesLignes(() => {
            const q = supabase.from('event_tickets').select('ticket_code, holder_name, holder_email, ticket_tier_name, status, checked_in, checked_in_at, checked_in_by').eq('ticket_id', String(eventId));
            return (Number.isFinite(t) ? q.gte('updated_at', new Date(t - RECOUVREMENT_MS).toISOString()) : q).order('ticket_code', { ascending: true });
        });
        return json(200, { a, billets });
    } catch (e) {
        console.error('Scan refresh error:', e);
        return json(500, { error: 'Unable to read tickets.' });
    }
}

/** Entrée directe : une seule écriture, qui ne touche qu'un billet valable, de cette soirée et pas encore entré.
 *  null : rien écrit, la suite dit pourquoi (déjà entré, autre soirée, remboursé, inconnu, ancien billet). */
async function entrerDirect(supabase, lu, eventId, valeurs) {
    const q = supabase.from('event_tickets').update(valeurs);
    const { data, error } = await (estCodeVip(lu) ? q.like('ticket_code', lu + '%') : q.eq('ticket_code', lu))
        .eq('ticket_id', eventId).eq('status', 'valid').eq('checked_in', false).select(RENDUS);
    if (error) throw error;
    return (data && data[0]) || null;
}

exports.handler = async function(event) {
    if (event.httpMethod === 'GET') return miseAJour(event);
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

    const checkedInAt = new Date().toISOString();
    const checkedInBy = admin.username || 'Makena admin';
    /* marque du téléphone (1 à 999) gardée dans les microsecondes de l'heure d'entrée : deux portes peuvent avoir le même compte */
    const marque = Number.isInteger(payload.marque) && payload.marque > 0 && payload.marque < 1000 ? String(payload.marque).padStart(3, '0') : null;
    const entree = { checked_in: true, checked_in_at: marque ? checkedInAt.replace('Z', marque + 'Z') : checkedInAt, checked_in_by: checkedInBy, updated_at: checkedInAt };
    const entre = async (billet, origine) => json(200, {
        status: 'checked_in',
        message: 'Ticket checked in successfully.',
        ticket: selectedEventName ? { ...billet, event_name: selectedEventName } : await nomActuel(billet, origine)
    });
    /* entrée renvoyée après une coupure : si c'est bien la nôtre qui est déjà passée, ce n'est pas une fraude */
    const reprise = Math.min(Number(payload.reprise) || 0, REPRISE_MAX_MS);
    const marqueDe = le => ((/\.(\d+)/.exec(String(le)) || [])[1] || '').padEnd(6, '0').slice(3, 6);
    const laNotre = b => reprise > 0 && marque && marqueDe(b.checked_in_at) === marque && b.checked_in_by === checkedInBy && Date.parse(b.checked_in_at) >= Date.now() - reprise - 2000;

    if (selectedEventId) {
        try {
            const direct = await entrerDirect(supabase, lu, selectedEventId, entree);
            if (direct) return entre(direct, { ticket_id: selectedEventId });
        } catch (e) {
            console.error('Ticket check-in error:', e);
            return json(500, { error: 'Unable to check in ticket.' });
        }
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
        .select('ticket_code, ticket_id, event_name, holder_name, holder_email, status, checked_in, checked_in_at, checked_in_by')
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
        if (laNotre(ticket)) return entre(ticket, ticket);
        return json(409, { status: 'already_checked_in', error: 'Ticket has already been checked in.', ticket: await nomActuel(ticket, ticket) });
    }

    const { data: updatedTicket, error: updateError } = await supabase
        .from('event_tickets')
        .update(entree)
        .eq('ticket_code', code)
        .eq('checked_in', false)
        .select(RENDUS)
        .maybeSingle();

    if (updateError) {
        console.error('Ticket check-in error:', updateError);
        return json(500, { error: 'Unable to check in ticket.' });
    }

    if (!updatedTicket) {
        // Un autre appareil a scanné ce billet entre la lecture et l'écriture.
        const { data: deja } = await supabase
            .from('event_tickets')
            .select(RENDUS)
            .eq('ticket_code', code)
            .maybeSingle();
        return json(409, { status: 'already_checked_in', error: 'Ticket has already been checked in.', ticket: await nomActuel(deja || ticket, ticket) });
    }

    return entre(updatedTicket, ticket);
};
