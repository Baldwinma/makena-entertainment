const { creerStripe } = require('./lib/stripe');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { requireRole } = require('./lib/admin-auth');
const { nomsSoirees, nomAffiche } = require('./lib/noms-soirees');
const { getSupabase } = require('./lib/supabase');
const { dejaRembourse } = require('./lib/remboursement');
const { lireRemboursements } = require('./lib/journal');
const { listTicketDefinitions, memeSoiree, soireesIncluses, choixDuPass } = require('./lib/ticket-catalog');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

// Montants fixés pour une soirée précise d'un pass ; sinon la part = prix du pass / nombre de soirées incluses.
const PACKAGE_REFUND_RULES = {
    dc_all_white_boat_party: { 'AfroPlusFest DC - Full Fest Pass': 7500 }
};

function partDuPass(ticketId, pass, montant) {
    const fixe = PACKAGE_REFUND_RULES[ticketId]?.[pass.name];
    if (fixe != null) return fixe;
    return Math.round((montant || 0) / (soireesIncluses(pass.id) || pass.includedEventIds).length);
}

const APPELS_STRIPE_SIMULTANES = 5;

/** Applique f à chaque élément, au plus n à la fois ; garde l'ordre. */
async function parLots(liste, n, f) {
    const res = new Array(liste.length);
    let i = 0;
    const ouvrier = async () => { while (i < liste.length) { const k = i++; res[k] = await f(liste[k]); } };
    await Promise.all(Array.from({ length: Math.min(n, liste.length) }, ouvrier));
    return res;
}

/* Remboursé réel lu chez Stripe. Stripe muet pour une commande : remboursé inconnu (null), jamais 0,
   pour ne pas proposer de rembourser une commande peut-être déjà remboursée. */
async function enrichWithRefundStatus(orders, stripe) {
    return parLots(orders, APPELS_STRIPE_SIMULTANES, async o => {
        if (!o.stripe_payment_intent_id) return { ...o, amountRefunded: 0 };
        try {
            const pi = await stripe.paymentIntents.retrieve(o.stripe_payment_intent_id, { expand: ['latest_charge'] });
            const deja = dejaRembourse(pi);
            if (deja === null) throw new Error('montant remboursé absent de la réponse');
            return { ...o, amountRefunded: deja };
        } catch (err) {
            console.error('admin-event-orders: remboursé illisible chez Stripe', o.id, err.message);
            return { ...o, amountRefunded: null, refundStatusUnknown: true };
        }
    });
}

exports.handler = async function(event) {
    await chargerBilletsSite(); // billets ajoutés dans l'admin (site:billets), sans erreur si la base est en panne
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });

    const admin = await requireRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });

    if (!process.env.STRIPE_SECRET_KEY) return json(500, { error: 'Stripe is not configured.' });

    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });

    const params = new URLSearchParams(event.queryStringParameters || {});
    const ticketId = params.get('eventId');
    if (!ticketId) return json(400, { error: 'eventId is required.' });

    const ticketDef = listTicketDefinitions().find(t => t.id === ticketId);
    if (!ticketDef) return json(400, { error: 'Unknown event.' });

    const stripe = creerStripe();
    /* soirée et pass renommés dans l'admin : nom actuel à l'écran ; les commandes se cherchent toujours par le nom du catalogue */
    const noms = await nomsSoirees();

    // Full refund orders — bought the cancelled event directly
    const { data: directOrders, error: directError } = await supabase
        .from('event_orders')
        .select('id, stripe_payment_intent_id, customer_name, customer_email, amount_total, currency, quantity, ticket_tier_summary, payment_status, purchased_at')
        .eq('event_name', ticketDef.name)
        .eq('payment_status', 'paid')
        .order('purchased_at', { ascending: false });

    if (directError) {
        console.error('admin-event-orders direct error:', directError);
        return json(500, { error: 'Failed to load orders.' });
    }

    /* même nom ≠ même soirée (2026/2027, deux brunchs) : on ne garde que les commandes dont un billet est bien de cette soirée */
    let commandesDirectes = directOrders || [];
    const nom = String(ticketDef.name || '').trim().toLowerCase();
    if (commandesDirectes.length && listTicketDefinitions().some(t => t.id !== ticketId && String(t.name || '').trim().toLowerCase() === nom)) {
        const { data: billets, error: errBillets } = await supabase
            .from('event_tickets')
            .select('order_id, ticket_id, event_date')
            .in('order_id', commandesDirectes.map(o => o.id));
        if (errBillets) {
            console.error('admin-event-orders tickets error:', errBillets);
            return json(500, { error: 'Failed to load orders.' });
        }
        const bonnes = new Set((billets || []).filter(b => memeSoiree(b, ticketId)).map(b => b.order_id));
        commandesDirectes = commandesDirectes.filter(o => bonnes.has(o.id));
    }

    // Partial refund orders — bought a package that includes this event
    const passes = listTicketDefinitions().filter(t => (soireesIncluses(t.id) || []).includes(ticketId));
    const packageNames = passes.map(p => p.name);
    const { data: packageOrders, error: packageError } = packageNames.length ? await supabase
        .from('event_orders')
        .select('id, stripe_payment_intent_id, customer_name, customer_email, amount_total, currency, quantity, ticket_tier_summary, event_name, payment_status, purchased_at')
        .in('event_name', packageNames)
        .eq('payment_status', 'paid')
        .order('purchased_at', { ascending: false }) : { data: [], error: null };

    if (packageError) {
        console.error('admin-event-orders package error:', packageError);
        return json(500, { error: 'Failed to load package orders.' });
    }

    /* Pass « au choix » (3X, Elite) : seulement les commandes qui ont choisi cette soirée ; part = prix ÷ (soirées × quantité) × billets de la soirée. */
    const auChoix = listTicketDefinitions().filter(t => !passes.includes(t) && (choixDuPass(t.id)?.soirees || []).includes(ticketId));
    let rawChoix = [];
    if (auChoix.length) {
        const { data: cmdChoix, error: errChoix } = await supabase
            .from('event_orders')
            .select('id, stripe_payment_intent_id, customer_name, customer_email, amount_total, currency, quantity, ticket_tier_summary, event_name, payment_status, purchased_at')
            .in('event_name', auChoix.map(p => p.name))
            .eq('payment_status', 'paid')
            .order('purchased_at', { ascending: false });
        const { data: billetsChoix, error: errBillets } = (cmdChoix || []).length ? await supabase
            .from('event_tickets')
            .select('order_id, ticket_id')
            .in('order_id', cmdChoix.map(o => o.id)) : { data: [], error: null };
        if (errChoix || errBillets) {
            console.error('admin-event-orders choice-pass error:', errChoix || errBillets);
            return json(500, { error: 'Failed to load package orders.' });
        }
        const parCommande = new Map();
        for (const b of billetsChoix || []) if (b.ticket_id === ticketId) parCommande.set(b.order_id, (parCommande.get(b.order_id) || 0) + 1);
        rawChoix = (cmdChoix || []).filter(o => parCommande.has(o.id)).map(o => {
            const pass = auChoix.find(p => p.name === o.event_name);
            const unites = choixDuPass(pass.id).nombre * Math.max(Number(o.quantity) || 1, 1);
            return { ...o, refundType: 'partial', refundAmount: Math.round((o.amount_total || 0) / unites) * parCommande.get(o.id), packageName: nomAffiche(noms, pass.id, o.event_name) };
        });
    }

    const rawFull = commandesDirectes.map(o => ({
        ...o, refundType: 'full', refundAmount: o.amount_total, packageName: null
    }));

    const rawPartial = (packageOrders || []).map(o => {
        const pass = passes.find(p => p.name === o.event_name);
        return {
            ...o, refundType: 'partial',
            refundAmount: partDuPass(ticketId, pass, o.amount_total),
            packageName: nomAffiche(noms, pass && pass.id, o.event_name)
        };
    }).concat(rawChoix);

    // Remboursé réel chez Stripe, 5 commandes à la fois (limite de débit Stripe)
    const [lus, traces] = await Promise.all([
        enrichWithRefundStatus([...rawFull, ...rawPartial], stripe),
        lireRemboursements(supabase).catch(err => { console.error('admin-event-orders: historique des remboursements non lu', err.message); return new Map(); })
    ]);
    const tout = lus.map(o => ({ ...o, remboursements: traces.get(o.stripe_payment_intent_id) || [] }));
    const fullRefundOrders = tout.slice(0, rawFull.length), partialRefundOrders = tout.slice(rawFull.length);

    return json(200, {
        eventName: nomAffiche(noms, ticketId, ticketDef.name),
        fullRefundOrders,
        partialRefundOrders
    });
};
