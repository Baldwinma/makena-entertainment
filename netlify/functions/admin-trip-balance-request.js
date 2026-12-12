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

const { TRIP_CONFIGS, chargerSejours } = require('./lib/trips');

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
    const fullBalance = (booking.price_per_person * booking.guest_count) - (booking.deposit_total || 0) - (booking.balance_paid_total || 0);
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
    const sejour = TRIP_CONFIGS[booking.trip_id] || TRIP_CONFIGS.PC2026;
    const roomLabel = sejour?.rooms[booking.room_type]?.label || booking.room_type;
    const produit = String(sejour?.balanceProductName || '{room} (Balance)').split('{room}').join(roomLabel);
    const pageSolde = sejour?.balancePage || 'trips.html';
    const guestName = [booking.primary_first_name, booking.primary_last_name].filter(Boolean).join(' ');

    let session;
    try {
        session = await stripe.checkout.sessions.create({
            mode: 'payment',
            customer_email: booking.primary_email,
            line_items: [
                {
                    price_data: {
                        currency: 'usd',
                        product_data: {
                            name: produit,
                            description: `Remaining balance for booking ${booking.booking_ref}. $${(booking.deposit_total / 100).toFixed(0)} deposit already paid.`
                        },
                        unit_amount: balanceTotal
                    },
                    quantity: 1
                }
            ],
            success_url: `${baseUrl}/${pageSolde}?balance=success&ref=${booking.booking_ref}`,
            cancel_url: `${baseUrl}/${pageSolde}`,
            metadata: {
                booking_type: 'trip_balance',
                booking_id: booking.id,
                booking_ref: booking.booking_ref
            }
        });
    } catch (err) {
        console.error('admin-trip-balance-request: Stripe error:', err);
        return json(500, { error: 'Unable to create payment link. Please try again.' });
    }

    const { error: majErreur } = await supabase
        .from('trip_bookings')
        .update({
            balance_total: balanceTotal,
            balance_stripe_session_id: session.id,
            updated_at: new Date().toISOString()
        })
        .eq('id', booking.id);
    // Le lien reste valable (le paiement est rattaché par booking_id) : on le renvoie, mais l'écart est journalisé.
    if (majErreur) console.error('admin-trip-balance-request: booking not updated for', booking.booking_ref, majErreur);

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
