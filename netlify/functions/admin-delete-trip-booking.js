const { getSupabase } = require('./lib/supabase');
const { requireRole } = require('./lib/admin-auth');
const { creerStripe } = require('./lib/stripe');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

/** Ferme la page de paiement encore ouverte : sinon le client paierait une réservation disparue. 'paye' : argent déjà pris. */
async function fermerPaiement(id) {
    if (!id) return null;
    const stripe = creerStripe();
    const s = await stripe.checkout.sessions.retrieve(id).catch(e => { if (e && e.statusCode === 404) return null; throw e; });
    if (!s) return null;
    if (s.status === 'complete' || s.payment_status === 'paid') return 'paye';
    if (s.status === 'open') await stripe.checkout.sessions.expire(s.id);
    return null;
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'DELETE') return json(405, { error: 'Method not allowed' });

    const admin = await requireRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });

    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });

    let payload;
    try {
        payload = JSON.parse(event.body || '{}');
    } catch {
        return json(400, { error: 'Invalid request body.' });
    }

    const { bookingId } = payload;
    if (!bookingId) return json(400, { error: 'bookingId is required.' });

    const { data: booking, error: fetchError } = await supabase
        .from('trip_bookings')
        .select('id, booking_ref, payment_status, stripe_session_id')
        .eq('id', bookingId)
        .single();

    if (fetchError || !booking) return json(404, { error: 'Booking not found.' });
    if (booking.payment_status === 'paid') return json(400, { error: 'Cannot delete a booking with a completed deposit payment.' });

    if (booking.payment_status === 'refunded') return json(400, { error: 'A refunded booking stays in the history.' });
    try {
        if (await fermerPaiement(booking.stripe_session_id) === 'paye') return json(409, { error: 'The customer just paid. Nothing was deleted. Refresh in a minute.' });
    } catch (err) {
        console.error('admin-delete-trip-booking: payment page not closed:', err && err.message);
        return json(503, { error: 'Stripe could not close the payment page. Nothing was deleted. Try again.' });
    }

    const { error: deleteError } = await supabase
        .from('trip_bookings')
        .delete()
        .eq('id', bookingId)
        .neq('payment_status', 'paid');

    if (deleteError) {
        console.error('admin-delete-trip-booking: delete error:', deleteError);
        return json(500, { error: 'Unable to delete booking. Please try again.' });
    }

    console.log('admin-delete-trip-booking:', booking.booking_ref, 'deleted by admin', admin.username);

    return json(200, { deleted: true, bookingRef: booking.booking_ref });
};
