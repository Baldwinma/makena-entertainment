const { creerStripe } = require('./lib/stripe');
const { getSupabase } = require('./lib/supabase');
const { requireRole } = require('./lib/admin-auth');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

const { getBaseUrl } = require('./lib/url-site');

const { chargerSejours } = require('./lib/trips');
const { restant, dejaOuverte, creerSession } = require('./lib/solde-sejour');

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

    const admin = await requireRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });

    if (!process.env.STRIPE_SECRET_KEY) return json(500, { error: 'Stripe not configured.' });

    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });

    let payload;
    try {
        payload = JSON.parse(event.body || '{}');
    } catch {
        return json(400, { error: 'Invalid request body.' });
    }

    const { bookingRef } = payload;
    if (!bookingRef) return json(400, { error: 'bookingRef is required.' });

    const { data: booking, error: fetchError } = await supabase
        .from('trip_bookings')
        .select('*')
        .eq('booking_ref', bookingRef.trim().toUpperCase())
        .single();

    if (fetchError || !booking) return json(404, { error: 'Booking not found.' });
    if (booking.payment_status !== 'paid') return json(400, { error: 'Deposit has not been paid for this booking.' });

    if (booking.balance_payment_status === 'paid') return json(400, { error: 'This booking is already fully paid.' });
    // Reste à payer : prix total − acompte − soldes déjà versés.
    const fullBalance = restant(booking);
    if (fullBalance <= 0) return json(400, { error: 'This booking is already fully paid.' });
    const customAmountDollars = parseFloat(payload.customAmount);
    const balanceTotal = (!isNaN(customAmountDollars) && customAmountDollars > 0)
        ? Math.round(customAmountDollars * 100)
        : fullBalance;

    if (balanceTotal <= 0) return json(400, { error: 'Amount must be greater than $0.' });
    if (balanceTotal > fullBalance) return json(400, { error: `Amount is more than the remaining balance ($${(fullBalance / 100).toFixed(2)}).` });

    const stripe = creerStripe();
    const baseUrl = getBaseUrl(event);
    await chargerSejours();
    const guestName = [booking.primary_first_name, booking.primary_last_name].filter(Boolean).join(' ');

    let session;
    try {
        const ouverte = await dejaOuverte(stripe, booking, balanceTotal);
        if (ouverte === 'paye') return json(409, { error: 'The customer just paid. Refresh in a minute to see the new balance.' });
        session = ouverte || await creerSession({ stripe, supabase, booking, montant: balanceTotal, base: baseUrl });
    } catch (err) {
        console.error('admin-trip-balance-request: Stripe error:', err);
        return json(500, { error: 'Unable to create payment link. Please try again.' });
    }

    console.log('admin-trip-balance-request: link generated for', booking.booking_ref, 'by admin', admin.username);

    return json(200, {
        checkoutUrl: session.url,
        bookingRef: booking.booking_ref,
        guestName,
        email: booking.primary_email,
        balanceTotal,
        balanceTotalFormatted: `$${(balanceTotal / 100).toFixed(2)}`
    });
};
