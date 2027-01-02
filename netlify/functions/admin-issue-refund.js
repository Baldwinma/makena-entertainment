const { creerStripe } = require('./lib/stripe');
const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { getTicketDefinition } = require('./lib/ticket-catalog');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { annulerBilletsRembourses, dejaRembourse, resteAilleurs } = require('./lib/remboursement');
const { noterRemboursement } = require('./lib/journal');

const OPERATION = /^[a-z0-9-]{8,64}$/i;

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

    /* deja : remboursé affiché à l'écran (centimes) ; operation : identifiant du clic, le même en cas de double envoi */
    const { paymentIntentId, amount, ticketId, deja, operation } = payload;

    if (typeof paymentIntentId !== 'string' || !paymentIntentId) return json(400, { error: 'paymentIntentId is required.' });
    if (!Number.isInteger(amount) || amount <= 0) return json(400, { error: 'amount must be a positive integer (cents).' });

    if (operation !== undefined && !OPERATION.test(String(operation))) return json(400, { error: 'Invalid operation.' });

    const stripe = creerStripe();

    /* Remboursé réel relu chez Stripe juste avant : un écran ouvert depuis longtemps ne rembourse pas deux fois */
    let paiement;
    try { paiement = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ['latest_charge'] }); } catch (err) {
        console.error('admin-issue-refund : paiement illisible chez Stripe', err.message);
        return json(503, { error: 'Stripe did not answer. Nothing was refunded. Try again.' });
    }
    const rendu = dejaRembourse(paiement);
    if (rendu === null) return json(503, { error: 'Stripe did not say how much was already refunded. Nothing was refunded.' });
    if (Number.isInteger(deja) && deja !== rendu) return json(409, { error: 'This order was refunded in the meantime. Nothing was refunded. Check the amount.', dejaRembourse: rendu });
    if (amount > (paiement.amount_received || 0) - rendu) return json(400, { error: 'The amount is more than what is left to refund.', dejaRembourse: rendu });

    /* en plusieurs fois : vider le premier paiement pour une seule soirée annulerait aussi les autres, encore dues */
    if (ticketId && paiement.metadata?.fp_plan && amount === (paiement.amount_received || 0) - rendu) {
        try { await chargerBilletsSite(); if (await resteAilleurs(getSupabase(), paymentIntentId, ticketId)) return json(409, { error: 'This would refund the whole first payment and cancel the other parties too. Refund at least 0.01 less here, and the rest in Stripe on another payment.' }); }
        catch (e) { console.error('admin-issue-refund : billets illisibles', e.message); return json(503, { error: 'The tickets could not be read. Nothing was refunded. Try again.' }); }
    }

    try {
        const refund = await stripe.refunds.create({
            payment_intent: paymentIntentId,
            amount,
            reason: 'requested_by_customer',
            expand: ['charge']
        }, operation ? { idempotencyKey: `remb-${paymentIntentId}-${operation}` } : undefined);
        /* L'argent est rendu : les billets correspondants ne sont plus valables.
           Tout remboursé → toute la commande ; sinon seulement la soirée indiquée (soirée annulée d'un pass). */
        const toutRembourse = !!(refund.charge && typeof refund.charge === 'object' && refund.charge.refunded);
        let ticketsCancelled = 0;
        const alertes = [];
        try {
            await chargerBilletsSite();
            const soiree = typeof ticketId === 'string' && getTicketDefinition(ticketId) ? ticketId : null;
            if (toutRembourse || soiree) {
                ticketsCancelled = await annulerBilletsRembourses(getSupabase(), { paymentIntentId, ticketId: toutRembourse ? null : soiree });
            }
        } catch (e) {
            console.error('Refund done but tickets not cancelled:', paymentIntentId, e && e.message);
            alertes.push('Refund issued, but the tickets could not be cancelled. Cancel them by hand.');
        }
        let trace = null;
        try {
            trace = await noterRemboursement(getSupabase(), { paymentIntentId, refundId: refund.id, par: admin.username, montant: refund.amount, soiree: typeof ticketId === 'string' ? ticketId.slice(0, 80) : null });
        } catch (e) {
            console.error('Refund done but not written in the history:', paymentIntentId, e.message);
            alertes.push('Refund issued, but it could not be written in the history.');
        }
        return json(200, { ok: true, refundId: refund.id, status: refund.status, amount: refund.amount, ticketsCancelled, ...(trace ? { trace } : {}), ...(alertes.length ? { warning: alertes.join(' ') } : {}) });
    } catch (err) {
        console.error('Stripe refund error:', err);
        return json(500, { error: err.message || 'Refund failed.' });
    }
};
