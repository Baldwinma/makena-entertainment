const crypto = require('crypto');
const { getSupabase } = require('./lib/supabase');
const { requireRole } = require('./lib/admin-auth');
const { toutesLignes } = require('./lib/lignes');
const { recuSejour } = require('./lib/recu-sejour');
const { lire: lireRendus } = require('./lib/rendus-sejour');
const { limiteEchecs, REPONSE_429 } = require('./lib/limite');

// Codes partenaire faux : 20 essais par adresse et par 10 minutes, puis l'adresse attend.
const essais = limiteEchecs('partenaire-afriskii', 20);

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify(body)
    };
}

/** Comparaison à temps constant (les empreintes ont toujours la même longueur). */
function memeJeton(recu, attendu) {
    const e = v => crypto.createHash('sha256').update(String(v)).digest();
    return crypto.timingSafeEqual(e(recu), e(attendu));
}

async function checkAuth(event) {
    // Code partenaire dans l'en-tête seulement (une adresse finit dans les journaux et l'historique), ou session admin.
    const h = event.headers || {};
    const partnerToken = h['x-partner-token'] || h['X-Partner-Token'];
    const expectedToken = process.env.AFRISKII_PARTNER_TOKEN;

    if (expectedToken && partnerToken && memeJeton(partnerToken, expectedToken)) {
        return { role: 'partner' };
    }

    const admin = await requireRole(event, 'gestion');
    if (admin) {
        return { role: 'admin' };
    }

    return null;
}

exports.handler = async function(event) {
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });

    if (essais.bloque(event)) return REPONSE_429;
    const auth = await checkAuth(event);
    if (!auth) { essais.echec(event); return json(401, { error: 'Unauthorized' }); }

    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });

    // Commandes et billets Afriskii / Apres Ski, séjours Snow Escape (références AS2027-), lus en entier.
    // Une lecture en échec : erreur à réessayer, jamais un total incomplet.
    const FILTRE = 'event_name.ilike.Afriskii%,event_name.ilike.Apres Ski%';
    let orders, tickets, lues, rendus;
    try {
        [orders, tickets, lues, rendus] = await Promise.all([
            toutesLignes(() => supabase.from('event_orders')
                .select('id, customer_name, customer_email, amount_total, currency, payment_status, event_name, quantity, ticket_tier_summary, purchased_at')
                .or(FILTRE).eq('payment_status', 'paid').order('purchased_at', { ascending: false }).order('id')),
            toutesLignes(() => supabase.from('event_tickets')
                .select('ticket_code, event_name, ticket_tier_name, ticket_tier_amount, holder_name, holder_email, status, checked_in, checked_in_at, created_at')
                .or(FILTRE).order('created_at', { ascending: false }).order('ticket_code')),
            toutesLignes(() => supabase.from('trip_bookings')
                .select('id, booking_ref, primary_first_name, primary_last_name, primary_email, primary_phone, room_type, price_per_person, guest_count, deposit_total, balance_total, balance_paid_total, payment_status, balance_payment_status, payment_type, paid_at, created_at')
                .like('booking_ref', 'AS2027-%').order('created_at', { ascending: false }).order('id')),
            lireRendus(supabase),
        ]);
    } catch (e) {
        console.error('admin-afriskii-orders:', e && e.message);
        return json(500, { error: 'Failed to load Afriskii sales. Please try again.' });
    }
    /* somme vraiment reçue : acompte, solde ou totalité, moins ce qui a été rendu */
    const recus = lues.map(b => recuSejour(b, rendus.get(String(b.id)) || 0).paye);
    const escapes = lues.map(({ id, price_per_person, balance_paid_total, ...b }) => b);

    const eventRevenueCents = orders.reduce((sum, o) => sum + (o.amount_total || 0), 0);
    const escapeRevenueCents = recus.reduce((sum, n) => sum + n, 0);

    // Per-ticket-type breakdown
    const byTicketType = {};
    for (const o of orders) {
        const key = o.event_name;
        if (!byTicketType[key]) {
            byTicketType[key] = { eventName: key, orderCount: 0, ticketCount: 0, revenueCents: 0 };
        }
        byTicketType[key].orderCount++;
        byTicketType[key].ticketCount += o.quantity || 0;
        byTicketType[key].revenueCents += o.amount_total || 0;
    }

    return json(200, {
        generatedAt: new Date().toISOString(),
        summary: {
            totalEventOrders: orders.length,
            totalTicketsSold: orders.reduce((sum, o) => sum + (o.quantity || 0), 0),
            totalEventRevenueCents: eventRevenueCents,
            totalEventRevenueUsd: (eventRevenueCents / 100).toFixed(2),
            snowEscapeBookings: recus.filter(n => n > 0).length, /* payées : une réservation abandonnée avant le paiement n'est pas une vente */
            snowEscapeRevenueCents: escapeRevenueCents,
            snowEscapeRevenueUsd: (escapeRevenueCents / 100).toFixed(2),
            combinedRevenueUsd: ((eventRevenueCents + escapeRevenueCents) / 100).toFixed(2)
        },
        byTicketType: Object.values(byTicketType),
        eventOrders: orders,
        tickets,
        snowEscapeBookings: escapes
    });
};
