// Solde d'un séjour : ce qu'il reste à payer, la session Stripe et le lien signé envoyé par e-mail (solde-payer.js).
// Sert à l'Admin (admin-trip-balance-request) et au rappel automatique (envois-auto.js).
const crypto = require('crypto');
const { TRIP_CONFIGS } = require('./trips');

/** Prix total − acompte − soldes déjà versés, en centimes. */
const restant = b => (b.price_per_person * b.guest_count) - (b.deposit_total || 0) - (b.balance_paid_total || 0);
const du = b => b.payment_status === 'paid' && b.balance_payment_status !== 'paid' && restant(b) > 0;
const configDe = b => TRIP_CONFIGS[b.trip_id] || TRIP_CONFIGS.PC2026;

const SECRET_MIN = 24;
const refPropre = r => String(r || '').trim().toUpperCase();
const signature = (ref, secret) => crypto.createHmac('sha256', String(secret)).update('solde|' + refPropre(ref)).digest('base64url');
/** Lien « payer mon solde », ou null sans clé de signature. */
function lienSolde(ref, base, env = process.env) {
    const s = env.UNSUBSCRIBE_SECRET;
    return typeof s === 'string' && s.length >= SECRET_MIN ? `${base.replace(/\/$/, '')}/.netlify/functions/solde-payer?ref=${encodeURIComponent(refPropre(ref))}&s=${signature(ref, s)}` : null;
}
function lienValide(ref, s, env = process.env) {
    const secret = env.UNSUBSCRIBE_SECRET;
    if (typeof secret !== 'string' || secret.length < SECRET_MIN || typeof s !== 'string' || !refPropre(ref)) return false;
    const a = Buffer.from(signature(ref, secret)), b = Buffer.from(s);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Session Stripe du solde, notée sur la réservation. Lève si Stripe refuse. */
async function creerSession({ stripe, supabase, booking, montant, base }) {
    const sejour = configDe(booking), chambre = sejour?.rooms[booking.room_type]?.label || booking.room_type, page = sejour?.balancePage || 'trips.html';
    const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: booking.primary_email,
        line_items: [{ price_data: { currency: 'usd', product_data: { name: String(sejour?.balanceProductName || '{room} (Balance)').split('{room}').join(chambre),
            description: `Remaining balance for booking ${booking.booking_ref}. $${(booking.deposit_total / 100).toFixed(0)} deposit already paid.` }, unit_amount: montant }, quantity: 1 }],
        success_url: `${base}/${page}?balance=success&ref=${booking.booking_ref}`,
        cancel_url: `${base}/${page}`,
        metadata: { booking_type: 'trip_balance', booking_id: booking.id, booking_ref: booking.booking_ref }
    });
    const { error } = await supabase.from('trip_bookings').update({ balance_total: montant, balance_stripe_session_id: session.id, updated_at: new Date().toISOString() }).eq('id', booking.id);
    // Le lien reste valable (le paiement est rattaché par booking_id) : on le rend, mais l'écart est journalisé.
    if (error) console.error('solde: booking not updated for', booking.booking_ref, error);
    return session;
}

module.exports = { restant, du, configDe, lienSolde, lienValide, creerSession };
