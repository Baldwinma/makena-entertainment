const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const comptes = require('./lib/comptes');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { requireRole } = require('./lib/admin-auth');
const { listTicketDefinitions, isPackageTicket } = require('./lib/ticket-catalog');
const { nomsSoirees, nomAffiche, nomRelease } = require('./lib/noms-soirees');

const UN_JOUR_MS = 24 * 60 * 60 * 1000;

/** Soirées scannables : D.C. et soirées ajoutées dans l'admin (comme avant), plus toute soirée à venir du catalogue (Portimão…) ; jamais un pass. */
function soireesScannables(maintenant = Date.now()) {
    const estPass = t => t.choix || isPackageTicket(t.id) || /(^|_)pass(_|$)/.test(t.id);
    const aVenir = t => { const d = Date.parse(String(t.date || '').split(' - ').pop()); return Number.isFinite(d) && d >= maintenant - UN_JOUR_MS; };
    return listTicketDefinitions().filter(t => !estPass(t) && (t.id.startsWith('dc_') || t.id.startsWith('site_') || aVenir(t)));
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

function normalizeEventName(name) {
    return String(name || '').trim().toLowerCase();
}

exports.handler = async function(event) {
    await chargerBilletsSite(); // billets ajoutés dans l'admin (site:billets), sans erreur si la base est en panne
    if (event.httpMethod !== 'GET') {
        return json(405, { error: 'Method not allowed' });
    }

    const admin = await requireRole(event, 'scan');
    if (!admin) {
        return json(401, { error: 'Admin login required.' });
    }

    const montants = comptes.autorise(admin.role, 'gestion');
    const supabase = getSupabase();
    if (!supabase) {
        return json(500, { error: 'Supabase is not configured.' });
    }

    // Trois lectures en parallèle ; les billets lus par pages (plus de 1000 billets comptés).
    const [lus, { data: recentScans, error: recentError }, { data: ebImports, error: ebError }] = await Promise.all([
        toutesLignes(() => supabase
            .from('event_tickets')
            .select('ticket_code, ticket_id, event_name, holder_name, holder_email, ticket_tier_id, ticket_tier_name, ticket_tier_amount, status, checked_in, checked_in_at, checked_in_by, created_at')
            .order('created_at', { ascending: false })
            .order('ticket_code', { ascending: true }))
            .then(data => ({ data, error: null }), error => ({ data: null, error })),
        supabase
            .from('event_tickets')
            .select('ticket_code, ticket_id, event_name, holder_name, holder_email, checked_in_at, checked_in_by')
            .eq('checked_in', true)
            .order('checked_in_at', { ascending: false })
            .limit(25),
        /* triés sur toutes les colonnes lues : deux lignes égales sont interchangeables d'une page à l'autre */
        toutesLignes(() => supabase
            .from('eventbrite_imports')
            .select('holder_name, holder_email, event_name, event_id, quantity, order_date')
            .order('event_id').order('holder_email').order('holder_name').order('order_date').order('event_name').order('quantity'))
            .then(data => ({ data, error: null }), error => ({ data: null, error }))
    ]);
    const { data: tickets, error } = lus;

    if (error) {
        console.error('Admin event summary error:', error);
        return json(500, { error: 'Unable to load events.' });
    }

    if (recentError) {
        console.error('Admin recent scans error:', recentError);
        return json(500, { error: 'Unable to load recent scans.' });
    }

    // Imports Eventbrite illisibles : tableau servi sans eux, la panne est journalisée.
    if (ebError) console.error('Admin eventbrite imports error:', ebError);

    // Billets comptés par soirée : identifiant du billet d'abord ; ancien billet sans identifiant → première soirée de ce nom.
    const soirees = soireesScannables();
    const ids = new Set(soirees.map(t => t.id));
    const parNom = new Map();
    soirees.forEach(t => { const k = normalizeEventName(t.name); if (!parNom.has(k)) parNom.set(k, t.id); });
    const soireeDe = ticket => (ticket.ticket_id && ids.has(ticket.ticket_id) ? ticket.ticket_id : (!ticket.ticket_id && parNom.get(normalizeEventName(ticket.event_name))) || null);
    const counts = new Map();
    (tickets || []).forEach(ticket => {
        const key = soireeDe(ticket);
        if (!key) {
            return;
        }

        const current = counts.get(key) || {
            totalTickets: 0,
            validTickets: 0,
            checkedInTickets: 0
        };
        /* remboursé ou annulé : plus attendu à la porte (sauf s'il est déjà entré) */
        if (ticket.checked_in || !['refunded', 'cancelled'].includes(ticket.status)) {
            current.totalTickets += 1;
        }
        if (ticket.status === 'valid') {
            current.validTickets += 1;
        }
        if (ticket.checked_in) {
            current.checkedInTickets += 1;
        }
        counts.set(key, current);
    });
    const noms = await nomsSoirees(); // nom affiché sur le site (renommé dans l'admin)

    // Build a lookup from event_id → internal ticket name
    const ticketNameById = new Map(
        listTicketDefinitions().map(t => [t.id, t.name])
    );

    // Build a map of Eventbrite ticket counts keyed by event_id
    const ebCounts = new Map();
    (ebImports || []).forEach(row => {
        const qty = Number(row.quantity) || 1;
        const current = ebCounts.get(row.event_id) || 0;
        ebCounts.set(row.event_id, current + qty);
    });

    const events = soirees.map(ticket => {
        const eventCounts = counts.get(ticket.id) || {
            totalTickets: 0,
            validTickets: 0,
            checkedInTickets: 0
        };
        const eventbriteTickets = ebCounts.get(ticket.id) || 0;

        return {
            id: ticket.id,
            name: nomAffiche(noms, ticket.id, ticket.name),
            date: ticket.date,
            time: ticket.time,
            location: ticket.location,
            totalTickets: eventCounts.totalTickets + eventbriteTickets,
            validTickets: eventCounts.validTickets + eventbriteTickets,
            checkedInTickets: eventCounts.checkedInTickets,
            eventbriteTickets
        };
    });

    const ebAttendees = (ebImports || []).map(row => ({
        ticketCode: null,
        eventId: row.event_id || null,
        eventName: nomAffiche(noms, row.event_id, ticketNameById.get(row.event_id) || row.event_name),
        holderName: row.holder_name || 'Guest',
        holderEmail: row.holder_email || '',
        tierName: 'Eventbrite',
        tierAmount: null,
        quantity: row.quantity || 1,
        status: 'valid',
        checkedIn: false,
        checkedInAt: null,
        purchasedAt: row.order_date,
        source: 'eventbrite'
    }));

    return json(200, {
        admin: {
            username: admin.username || 'Makena admin'
        },
        events,
        attendees: [
            ...(tickets || []).map(ticket => ({
                ticketCode: ticket.ticket_code,
                eventId: soireeDe(ticket),
                eventName: nomAffiche(noms, soireeDe(ticket), ticket.event_name),
                holderName: ticket.holder_name || 'Guest',
                holderEmail: ticket.holder_email || '',
                tierName: nomRelease(ticket.ticket_id, ticket.ticket_tier_id, ticket.ticket_tier_name) || 'General Admission',
                tierAmount: montants ? ticket.ticket_tier_amount : null, /* l'accueil scanne, il ne voit pas les prix payés */
                quantity: 1,
                status: ticket.status,
                checkedIn: Boolean(ticket.checked_in),
                checkedInAt: ticket.checked_in_at,
                checkedInBy: ticket.checked_in_by || null,
                purchasedAt: ticket.created_at,
                ...(ticket.ticket_id ? {} : { sansId: true }), /* ancien billet : le scan demande toujours au serveur */
                source: 'makena'
            })),
            ...ebAttendees
        ],
        recentScans: (recentScans || []).map(x => ({ ...x, event_id: soireeDe(x) }))
    });
};
