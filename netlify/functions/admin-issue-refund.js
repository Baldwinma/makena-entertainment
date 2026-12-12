const { creerStripe } = require('./lib/stripe');
const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { getTicketDefinition } = require('./lib/ticket-catalog');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { annulerBilletsRembourses } = require('./lib/remboursement');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

exports.handler = async function(event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

    const admin = await requireRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });

    if (!process.env.STRIPE_SECRET_KEY) return json(500, { error: 'Stripe is not configured.' });

    let payload;
    try { payload = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid JSON.' }); }

    const { paymentIntentId, amount, ticketId } = payload;

    if (!paymentIntentId) return json(400, { error: 'paymentIntentId is required.' });
    if (!Number.isInteger(amount) || amount <= 0) return json(400, { error: 'amount must be a positive integer (cents).' });

    const stripe = creerStripe();

    try {
        const refund = await stripe.refunds.create({
            payment_intent: paymentIntentId,
            amount,
            reason: 'requested_by_customer',
            expand: ['charge']
        });
        /* L'argent est rendu : les billets correspondants ne sont plus valables.
           Tout remboursé → toute la commande ; sinon seulement la soirée indiquée (soirée annulée d'un pass). */
        const toutRembourse = !!(refund.charge && typeof refund.charge === 'object' && refund.charge.refunded);
        let ticketsCancelled = 0, warning;
        try {
            await chargerBilletsSite();
            const soiree = typeof ticketId === 'string' && getTicketDefinition(ticketId) ? ticketId : null;
            if (toutRembourse || soiree) {
                ticketsCancelled = await annulerBilletsRembourses(getSupabase(), { paymentIntentId, ticketId: toutRembourse ? null : soiree });
            }
        } catch (e) {
            console.error('Refund done but tickets not cancelled:', paymentIntentId, e && e.message);
            warning = 'Refund issued, but the tickets could not be cancelled. Try again or cancel them by hand.';
        }
        return json(200, { ok: true, refundId: refund.id, status: refund.status, amount: refund.amount, ticketsCancelled, ...(warning ? { warning } : {}) });
    } catch (err) {
        console.error('Stripe refund error:', err);
        return json(500, { error: err.message || 'Refund failed.' });
    }
};
