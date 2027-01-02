const { creerStripe } = require('./lib/stripe');
const {
    saveTicketsToSupabase,
    markOrderEmailStatus,
    sendTicketsAutomatically,
    recordAmbassadorSale
} = require('./lib/process-checkout-session');
const { sendTripConfirmationEmail, sendBalanceConfirmationEmail } = require('./lib/trip-emails');
const echeances = require('./lib/echeances');
const suivi = require('./lib/suivi-fois');

const { prevenirVente, pousserVente } = require('./lib/notif-vente');
const { verifierStock } = require('./lib/push-stock');
const push = require('./lib/push');
const dire = require('./lib/push-messages');

exports.handler = async function(event) {
    if (event.httpMethod !== 'POST') {
        return { statusCode: 405, body: 'Method not allowed' };
    }

    if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
        console.error('stripe-webhook: missing environment variables');
        return { statusCode: 500, body: 'Server configuration error' };
    }

    const sig = event.headers['stripe-signature'];
    if (!sig) {
        return { statusCode: 400, body: 'Missing stripe-signature header' };
    }

    const stripe = creerStripe();

    let stripeEvent;
    try {
        const rawBody = event.isBase64Encoded
            ? Buffer.from(event.body, 'base64').toString('utf8')
            : event.body;
        stripeEvent = stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET);
    } catch (err) {
        console.error('Webhook signature verification failed:', err.message);
        return { statusCode: 400, body: `Webhook Error: ${err.message}` };
    }

    // Remboursement total (fait dans l'admin ou directement dans Stripe) : les billets ne sont plus valables.
    if (stripeEvent.type === 'charge.refunded') {
        const charge = stripeEvent.data.object || {};
        const pi = typeof charge.payment_intent === 'object' ? charge.payment_intent && charge.payment_intent.id : charge.payment_intent;
        const supabase = require('./lib/supabase').getSupabase();
        let cas = charge.metadata?.fp_parent ? 'echeance' : 'billets';
        /* commande en plusieurs fois : somme rendue, pour l'écran Ventes */
        if (supabase && charge.amount_refunded > 0) {
            try { await suivi.noterRendu(supabase, charge); }
            catch (err) { console.error('stripe-webhook: refunded amount not recorded:', err && err.message); return { statusCode: 500, body: 'Refund not recorded' }; }
        }
        if (supabase && pi && charge.amount_refunded > 0) {
            try { if (await require('./lib/rendus-sejour').noter(supabase, charge, pi, stripe)) cas = 'autre'; }
            catch (err) { console.error('stripe-webhook: trip refund not recorded:', err && err.message); return { statusCode: 500, body: 'Refund not recorded' }; }
        }
        const prevenirRemboursement = () => push.prevenir('remboursement', dire.remboursement(charge, cas), { id: `${charge.id}-${charge.amount_refunded}` });
        if (!charge.refunded || !pi) { if (charge.amount_refunded > 0) await prevenirRemboursement(); return { statusCode: 200, body: JSON.stringify({ received: true }) }; }
        if (!supabase) { console.error('stripe-webhook: Supabase not configured, refunded tickets not cancelled'); return { statusCode: 500, body: 'Storage unavailable' }; }
        try {
            const n = await require('./lib/remboursement').annulerBilletsRembourses(supabase, { paymentIntentId: pi });
            console.log('stripe-webhook: refund recorded,', n, 'ticket(s) cancelled');
            // Acompte d'un paiement en plusieurs fois remboursé : plus aucune échéance prélevée.
            await echeances.arreterPlan(stripe, pi);
            if (!n && cas === 'billets') {
                /* aucun billet annulé ici : déjà fait par l'admin, ou paiement sans billets (séjour) */
                const { data } = await supabase.from('event_orders').select('id').eq('stripe_payment_intent_id', pi).limit(1);
                if (!(data || []).length) cas = 'autre';
            }
            await prevenirRemboursement();
        } catch (err) {
            console.error('stripe-webhook: refund not recorded:', err && err.message);
            return { statusCode: 500, body: 'Failed to cancel refunded tickets' };
        }
        return { statusCode: 200, body: JSON.stringify({ received: true }) };
    }

    // Litige bancaire : l'équipe est prévenue ; perdu, l'argent est repris et les billets ne valent plus rien.
    if (stripeEvent.type === 'charge.dispute.created' || stripeEvent.type === 'charge.dispute.closed') {
        const litige = stripeEvent.data.object || {}, pi = litige.payment_intent && (litige.payment_intent.id || litige.payment_intent);
        const perdu = stripeEvent.type === 'charge.dispute.closed' && litige.status === 'lost';
        let sejour = false;
        if (perdu && pi) {
            const supabase = require('./lib/supabase').getSupabase();
            if (!supabase) return { statusCode: 500, body: 'Storage unavailable' };
            try {
                /* paiement suivant d'un plan : les billets et le plan tiennent au premier */
                const paiement = await stripe.paymentIntents.retrieve(pi), premier = paiement?.metadata?.fp_parent || pi, recu = paiement?.amount_received || 0;
                sejour = await require('./lib/rendus-sejour').noter(supabase, { amount: recu, amount_refunded: litige.amount, refunded: litige.amount >= recu, currency: litige.currency }, pi, stripe);
                await require('./lib/remboursement').annulerBilletsRembourses(supabase, { paymentIntentId: premier });
                await echeances.arreterPlan(stripe, premier);
            } catch (err) { console.error('stripe-webhook: lost dispute, tickets not cancelled:', err && err.message); return { statusCode: 500, body: 'Failed to cancel tickets' }; }
        }
        await push.prevenir('probleme', dire.litige(litige, stripeEvent.type.endsWith('created') ? 'ouvert' : perdu ? (sejour ? 'sejour' : 'perdu') : 'clos'), { id: `${litige.id}-${litige.status}` });
        return { statusCode: 200, body: JSON.stringify({ received: true }) };
    }

    // Panier abandonné : session de billets expirée → une relance par e-mail (accord promotions donné dans Stripe).
    if (stripeEvent.type === 'checkout.session.expired') {
        const supabase = require('./lib/supabase').getSupabase();
        if (!supabase) return { statusCode: 200, body: JSON.stringify({ received: true }) };
        try { await require('./lib/relance-panier').relancerPanier(supabase, stripeEvent.data.object); }
        catch (err) { console.error('stripe-webhook: cart reminder not sent:', err && err.message); return { statusCode: 500, body: 'Cart reminder failed' }; }
        return { statusCode: 200, body: JSON.stringify({ received: true }) };
    }

    /* « async_payment_succeeded » : paiement confirmé plus tard (virement, prélèvement bancaire), traité comme un achat payé */
    if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(stripeEvent.type)) {
        return { statusCode: 200, body: JSON.stringify({ received: true }) };
    }

    const sessionSnap = stripeEvent.data.object;

    // Paiement en plusieurs fois : nouvelle carte enregistrée depuis le lien de l'e-mail de carte refusée.
    if (sessionSnap.mode === 'setup' && sessionSnap.metadata && sessionSnap.metadata.fp_parent) {
        try { await echeances.carteMiseAJour(stripe, sessionSnap); }
        catch (err) { console.error('stripe-webhook: new card not saved on the payment plan:', err && err.message); return { statusCode: 500, body: 'Card update failed' }; }
        return { statusCode: 200, body: JSON.stringify({ received: true }) };
    }

    /* « no_payment_required » : commande de billets gratuite (code promo à 100 %) ; un séjour doit toujours être payé */
    const typeResa = sessionSnap.metadata && sessionSnap.metadata.booking_type;
    const gratuite = sessionSnap.payment_status === 'no_payment_required' && typeResa !== 'trip' && typeResa !== 'trip_balance';
    if (sessionSnap.payment_status !== 'paid' && !gratuite) {
        return { statusCode: 200, body: JSON.stringify({ received: true }) };
    }

    // Retrieve the full session with all fields we need (the webhook payload is minimal)
    let session;
    try {
        session = await stripe.checkout.sessions.retrieve(sessionSnap.id, {
            expand: [
                'line_items.data.price.product',
                'payment_intent',
                'payment_intent.latest_charge',
                'total_details.breakdown'
            ]
        });
    } catch (err) {
        console.error('stripe-webhook: failed to retrieve full session:', err);
        return { statusCode: 500, body: 'Failed to retrieve session' };
    }

    const lineItems = session.line_items.data;
    /* vente enregistrée en retard (base en panne) et déjà rendue dans Stripe : notée, mais aucun billet valable */
    const dejaRendu = session.payment_intent?.latest_charge?.refunded === true ? session.payment_intent.latest_charge : null;
    /* même règle sur la session complète (l'événement peut arriver sans ses métadonnées) */
    const typeComplet = session.metadata && session.metadata.booking_type;
    if (session.payment_status !== 'paid' && (typeComplet === 'trip' || typeComplet === 'trip_balance')) {
        return { statusCode: 200, body: JSON.stringify({ received: true }) };
    }

    // Règle : ne jamais répondre 200 pour un paiement que la base n'a pas enregistré — Stripe ne réessaierait plus.
    const piId = typeof session.payment_intent === 'object' ? session.payment_intent?.id : session.payment_intent;
    const nonRapproche = quoi => console.error(`stripe-webhook: PAID BUT UNMATCHED ${quoi} — session ${session.id}, booking ${session.metadata?.booking_id || '?'}, ref ${session.metadata?.booking_ref || '?'}, ${(session.amount_total || 0) / 100}`);

    /* confirmation de séjour pas partie : l'argent est noté, le propriétaire est prévenu et la renvoie depuis l'Admin */
    const mailPerdu = (quoi, s) => require('./lib/incidents').noterDoucement('sejour', `${s.metadata.booking_ref || s.metadata.booking_id} (${quoi})`);

    // Handle trip balance payments
    if (session.metadata && session.metadata.booking_type === 'trip_balance') {
        const supabase = require('./lib/supabase').getSupabase();
        if (!supabase) { console.error('stripe-webhook: Supabase not configured, trip balance not recorded'); return { statusCode: 500, body: 'Storage unavailable' }; }
        if (!session.metadata.booking_id) { nonRapproche('trip balance (no booking_id)'); return { statusCode: 200, body: JSON.stringify({ received: true }) }; }
        const { data: booking, error: lecture } = await supabase
            .from('trip_bookings')
            .select('price_per_person, guest_count, deposit_total, balance_paid_total, balance_stripe_payment_intent_id')
            .eq('id', session.metadata.booking_id)
            .maybeSingle();
        if (lecture) { console.error('stripe-webhook: trip balance read error:', lecture); return { statusCode: 500, body: 'Failed to read booking' }; }
        if (!booking) { nonRapproche('trip balance'); return { statusCode: 200, body: JSON.stringify({ received: true }) }; }
        // Événement renvoyé par Stripe : ce paiement est déjà compté.
        // La colonne garde tous les paiements de solde déjà comptés (séparés par des virgules), pas seulement le dernier.
        const dejaComptes = String(booking.balance_stripe_payment_intent_id || '').split(',').filter(Boolean);
        if (piId && dejaComptes.includes(piId)) return { statusCode: 200, body: JSON.stringify({ received: true, duplicate: true }) };

        const amountPaid = session.amount_total || 0;
        const avant = booking.balance_paid_total || 0;
        const newBalancePaidTotal = avant + amountPaid;
        const totalTripCost = booking.price_per_person * booking.guest_count;
        const isFullyPaid = newBalancePaidTotal >= (totalTripCost - (booking.deposit_total || 0));
        const updatePayload = { balance_paid_total: newBalancePaidTotal, balance_stripe_payment_intent_id: [...dejaComptes, piId].filter(Boolean).join(','), updated_at: new Date().toISOString() };
        if (isFullyPaid) {
            updatePayload.balance_payment_status = 'paid';
            updatePayload.balance_paid_at = new Date().toISOString();
        }
        // Écriture conditionnelle : si un autre paiement a modifié le total entre-temps, 0 ligne → 500 et Stripe réessaie.
        let maj = supabase.from('trip_bookings').update(updatePayload).eq('id', session.metadata.booking_id);
        maj = booking.balance_paid_total == null ? maj.is('balance_paid_total', null) : maj.eq('balance_paid_total', avant);
        const { data: lignes, error: balanceUpdateError } = await maj.select('id');
        if (balanceUpdateError || !lignes || !lignes.length) {
            console.error('stripe-webhook: trip balance update error:', balanceUpdateError || 'concurrent update');
            return { statusCode: 500, body: 'Failed to record balance payment' };
        }
        console.log('stripe-webhook: trip balance payment recorded:', session.metadata.booking_ref, `$${(amountPaid / 100).toFixed(2)}`);
        await prevenirVente(session, lineItems);
        if (isFullyPaid) {
            try { await sendBalanceConfirmationEmail(supabase, session.metadata.booking_id); }
            catch (err) { console.error('stripe-webhook: balance confirmation email error:', err); await mailPerdu('solde', session); }
        }
        await pousserVente(session, lineItems);
        return { statusCode: 200, body: JSON.stringify({ received: true }) };
    }

    // Handle trip payments (deposit or full)
    if (session.metadata && session.metadata.booking_type === 'trip') {
        const supabase = require('./lib/supabase').getSupabase();
        if (!supabase) { console.error('stripe-webhook: Supabase not configured, trip payment not recorded'); return { statusCode: 500, body: 'Storage unavailable' }; }
        if (!session.metadata.booking_id) { nonRapproche('trip (no booking_id)'); return { statusCode: 200, body: JSON.stringify({ received: true }) }; }
        const isFullPayment = session.metadata.payment_type === 'full';
        const { data: resa, error: lectureResa } = await supabase
            .from('trip_bookings')
            .select('payment_status, stripe_payment_intent_id, price_per_person, guest_count, deposit_total')
            .eq('id', session.metadata.booking_id)
            .maybeSingle();
        if (lectureResa) { console.error('stripe-webhook: trip booking read error:', lectureResa); return { statusCode: 500, body: 'Failed to read booking' }; }
        if (!resa) { nonRapproche('trip'); return { statusCode: 200, body: JSON.stringify({ received: true }) }; }
        // Événement renvoyé par Stripe : paiement déjà enregistré, ni réécriture ni second e-mail (les billets en option sont revérifiés).
        const dejaPaye = ['paid', 'refunded'].includes(resa.payment_status) && piId && resa.stripe_payment_intent_id === piId;
        if (!dejaPaye) {
            const updatePayload = {
                payment_status: 'paid',
                stripe_payment_intent_id: piId,
                paid_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            };
            if (isFullPayment) {
                // Mark balance as paid too — no separate balance collection needed
                updatePayload.balance_payment_status = 'paid';
                // En cents de dollar du séjour (prix moins acompte) : le montant Stripe peut être en autre devise, frais compris.
                updatePayload.balance_paid_total = Math.max(0, (resa.price_per_person || 0) * (resa.guest_count || 0) - (resa.deposit_total || 0));
                updatePayload.balance_paid_at = new Date().toISOString();
            }
            const { data: lignes, error: tripUpdateError } = await supabase
                .from('trip_bookings')
                .update(updatePayload)
                .eq('id', session.metadata.booking_id)
                .select('id');
            if (tripUpdateError) {
                console.error('stripe-webhook: trip booking update error:', tripUpdateError);
                return { statusCode: 500, body: 'Failed to record trip payment' };
            }
            // Réservation supprimée pendant le paiement : l'argent est pris, il faut le voir dans les journaux.
            if (!lignes || !lignes.length) { nonRapproche('trip'); return { statusCode: 200, body: JSON.stringify({ received: true }) }; }
            console.log('stripe-webhook: trip booking confirmed:', session.metadata.booking_ref);
        }
        /* déjà rendue dans Stripe : hors du bloc précédent, pour qu'un renvoi de l'événement la note aussi */
        if (dejaRendu) {
            try { await require('./lib/rendus-sejour').noter(supabase, dejaRendu, piId, stripe); }
            catch (err) { console.error('stripe-webhook: refunded trip not recorded:', err && err.message); return { statusCode: 500, body: 'Refund not recorded' }; }
            return { statusCode: 200, body: JSON.stringify({ received: true, refunded: true }) };
        }
        if (!dejaPaye) {
            try { await sendTripConfirmationEmail(supabase, session.metadata.booking_id, { amount_total: session.amount_total, currency: session.currency }); }
            catch (err) { console.error('stripe-webhook: trip confirmation email error:', err); await mailPerdu('acompte', session); }
            await prevenirVente(session, lineItems);
        }
        // Billets payés avec le séjour (forfait ski) : émis comme une commande de billets, écritures sans doublon.
        const options = lineItems.filter(li => li.price && li.price.product && typeof li.price.product === 'object' && li.price.product.metadata && li.price.product.metadata.ticket_id);
        if (options.length) {
            const commande = { ...session, amount_total: options.reduce((t, li) => t + (li.amount_total || 0), 0) };
            let billets;
            try { billets = await saveTicketsToSupabase(commande, options); }
            catch (err) { console.error('stripe-webhook: trip add-on tickets error:', err); return { statusCode: 500, body: 'Failed to save tickets' }; }
            if (!billets || !billets.stored) { console.error('stripe-webhook: trip add-on tickets not stored —', billets && billets.reason, '— session', session.id); return { statusCode: 500, body: 'Failed to save tickets' }; }
            try { await sendTicketsAutomatically({ headers: {} }, billets.order, billets.tickets); }
            catch (emailError) {
                console.error('stripe-webhook: trip add-on ticket email error:', emailError);
                if (!emailError.definitif) return { statusCode: 500, body: 'Ticket email failed' };
            }
        }
        /* pixel Meta accepté : réservation envoyée à Meta (montant de ce paiement seulement, acompte ou totalité ; le solde n'est jamais envoyé ; même identifiant à chaque renvoi : Meta la compte une fois) */
        await require('./lib/meta-capi').envoyerAchat(session, { quantite: Number(session.metadata.guest_count) || 1, ids: [String(session.metadata.booking_ref || '').split('-')[0]].filter(Boolean) });
        await pousserVente(session, lineItems);
        return { statusCode: 200, body: JSON.stringify({ received: true, ...(dejaPaye ? { duplicate: true } : {}) }) };
    }

    // Save order + tickets to Supabase
    let storage;
    try {
        storage = await saveTicketsToSupabase(session, lineItems);
    } catch (err) {
        console.error('stripe-webhook: saveTicketsToSupabase error:', err);
        // Return 500 so Stripe retries the webhook
        return { statusCode: 500, body: 'Failed to save tickets' };
    }
    if (!storage || !storage.stored) {
        console.error('stripe-webhook: order not stored —', storage && storage.reason, '— session', session.id);
        return { statusCode: 500, body: 'Failed to save tickets' };
    }

    if (dejaRendu) {
        try { await require('./lib/remboursement').annulerBilletsRembourses(require('./lib/supabase').getSupabase(), { paymentIntentId: piId }); await echeances.arreterPlan(stripe, piId); }
        catch (err) { console.error('stripe-webhook: refunded order, tickets not cancelled:', err && err.message); return { statusCode: 500, body: 'Failed to cancel refunded tickets' }; }
        return { statusCode: 200, body: JSON.stringify({ received: true, refunded: true }) };
    }

    await prevenirVente(session, lineItems); /* équipe prévenue ; ne lève jamais, une seule fois par commande */

    // Vente d'ambassadeur : un échec n'empêche pas l'envoi des billets, mais Stripe réessaiera (écriture sans doublon).
    let venteRatee = false;
    try {
        await recordAmbassadorSale(stripe, session, storage);
    } catch (err) {
        venteRatee = true;
        console.error('stripe-webhook: recordAmbassadorSale error:', err);
    }

    // Send ticket emails
    const order = storage.order || {
        customer_email: session.customer_details && session.customer_details.email,
        ticket_email_sent_at: null
    };
    const sourceTickets = storage.stored ? storage.tickets : [];

    // getBaseUrl in send-ticket-email falls back to SITE_URL when headers are empty,
    // which is always set on Netlify — so this minimal event object is safe
    const netlifyEvent = { headers: {} };

    try {
        await sendTicketsAutomatically(netlifyEvent, order, sourceTickets);
    } catch (emailError) {
        console.error('stripe-webhook: ticket email error:', emailError);
        if (order.id) {
            try { await markOrderEmailStatus(order.id, { ticket_email_error: emailError.message || 'Unable to send ticket email.' }); }
            catch (err) { console.error('stripe-webhook: could not record the email error:', err.message); }
        }
        // Refus définitif (adresse invalide…) : réessayer pendant trois jours ne servirait à rien ; l'erreur est notée sur la commande.
        // Sinon 500 : Stripe réessaie ; envoi réservé de façon atomique et clé anti-doublon par billet.
        if (!emailError.definitif) return { statusCode: 500, body: 'Ticket email failed' };
    }

    // Paiement en plusieurs fois : échéancier envoyé, adresse gardée pour les prélèvements suivants (une seule fois).
    if (session.metadata && session.metadata.fp_fois) {
        try { await echeances.apresAcompte(stripe, session); }
        catch (err) { console.error('stripe-webhook: payment plan not started:', err && err.message); return { statusCode: 500, body: 'Payment plan not started' }; }
    }

    /* push à l'équipe (vente, release bientôt épuisée ou épuisée) : en dernier, court, ne lève jamais */
    await Promise.all([pousserVente(session, lineItems), verifierStock(lineItems)]);

    if (venteRatee) return { statusCode: 500, body: 'Ambassador sale not recorded' };
    return { statusCode: 200, body: JSON.stringify({ received: true }) };
};

