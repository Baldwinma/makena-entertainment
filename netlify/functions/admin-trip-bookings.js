const { getSupabase } = require('./lib/supabase');
const { requireRole } = require('./lib/admin-auth');
const { toutesLignes } = require('./lib/lignes');
const { parPaquets } = require('./lib/commande-multiple');
const rendusSejour = require('./lib/rendus-sejour');
const { chargerSejours, nomsSejours } = require('./lib/trips');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });

    const admin = await requireRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });

    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });

    /* listes entières (1000 lignes au plus par lecture) ; voyageurs illisibles : erreur à réessayer, jamais une liste sans eux */
    let bookings, rendus, guests;
    try {
        [bookings, rendus] = await Promise.all([
            toutesLignes(() => supabase.from('trip_bookings').select('*').order('created_at', { ascending: false }).order('id')),
            rendusSejour.lire(supabase).catch(e => { console.error('admin-trip-bookings: refunds not read:', e.message); return new Map(); }),
            chargerSejours()
        ]);
        guests = await parPaquets(bookings.map(b => b.id), ids => toutesLignes(() => supabase.from('trip_booking_guests').select('*').in('booking_id', ids).order('booking_id').order('guest_number')));
    } catch (e) {
        console.error('admin-trip-bookings:', e && e.message);
        return json(500, { error: 'Unable to load bookings.' });
    }

    const guestsByBooking = {};
    for (const g of guests) {
        if (!guestsByBooking[g.booking_id]) guestsByBooking[g.booking_id] = [];
        guestsByBooking[g.booking_id].push(g);
    }

    const result = bookings.map(b => ({
        ...b,
        rendu: rendus.get(String(b.id)) || 0,
        guests: guestsByBooking[b.id] || []
    }));

    return json(200, { bookings: result, sejours: nomsSejours() });
};
