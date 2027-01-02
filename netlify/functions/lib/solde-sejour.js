// Solde d'un séjour : ce qu'il reste à payer, la session Stripe et le lien signé envoyé par e-mail (solde-payer.js).
// Sert à l'Admin (admin-trip-balance-request) et au rappel automatique (envois-auto.js).
const crypto = require('crypto');
const { TRIP_CONFIGS } = require('./trips');

/** Prix total − acompte − soldes déjà versés, en centimes. */
const restant = b => (b.price_per_person * b.guest_count) - (b.deposit_total || 0) - (b.balance_paid_total || 0);
const du = b => b.payment_status === 'paid' && b.balance_payment_status !== 'paid' && restant(b) > 0;
/* séjour introuvable : undefined, jamais un autre séjour (ses textes et sa fin seraient faux) */
const configDe = b => TRIP_CONFIGS[b.trip_id];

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

/** Session déjà ouverte pour cette réservation : la même somme est reprise, une autre est fermée. 'paye' : payée, pas encore comptée. */
async function dejaOuverte(stripe, b, montant) {
    if (!b.balance_stripe_session_id) return null;
    const s = await stripe.checkout.sessions.retrieve(b.balance_stripe_session_id, { expand: ['payment_intent'] }).catch(e => { if (e && e.statusCode === 404) return null; throw e; });
    if (!s) return null;
    /* prélèvement bancaire accepté, argent pas encore arrivé : pas de second paiement */
    if (s.status === 'complete' && s.payment_status !== 'paid') return s.payment_intent?.status === 'processing' ? 'paye' : null;
    if (s.status === 'complete') return s.payment_status === 'paid' && !String(b.balance_stripe_payment_intent_id || '').split(',').includes(String(s.payment_intent?.id || s.payment_intent || '')) ? 'paye' : null;
    if (s.status !== 'open') return null;
    if (s.amount_total === montant && s.url) return s;
    await stripe.checkout.sessions.expire(s.id); /* refusé si le client vient de payer : l'erreur arrête tout, aucun second paiement */
    return null;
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

module.exports = { restant, du, configDe, lienSolde, lienValide, dejaOuverte, creerSession };
