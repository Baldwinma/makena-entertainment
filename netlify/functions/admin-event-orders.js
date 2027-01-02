const { creerStripe } = require('./lib/stripe');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { requireRole } = require('./lib/admin-auth');
const { nomsSoirees, nomAffiche } = require('./lib/noms-soirees');
const { getSupabase } = require('./lib/supabase');
const { dejaRembourse } = require('./lib/remboursement');
const { lireRemboursements } = require('./lib/journal');
const suiviFois = require('./lib/suivi-fois');
const { toutesLignes } = require('./lib/lignes');
const { decouper, parPaquets } = require('./lib/commande-multiple');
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

/** Commande en plusieurs fois : `amount_total` n'est que le premier paiement. La part d'une soirée se calcule sur le prix entier
 *  (payé et à venir) ; rendre tout le premier paiement annulerait la commande entière, il en reste donc toujours un centime,
 *  même après avoir déjà rendu d'autres soirées (`rendues`).
 *  foisSuite : ce qui manque alors, à rendre dans Stripe sur un autre paiement. */
function partEnPlusieursFois(o, traces, rendues = []) {
    const s = o.refundType === 'partial' && traces.get(o.stripe_payment_intent_id), paye = Number(o.amount_total) || 0;
    if (!s || !paye) return o;
    const part = Math.round(o.refundAmount * (paye + (Number(s.suite) || 0) + (Number(s.reste) || 0)) / paye), ailleurs = rendues.reduce((t, r) => t + (Number(r.montant) || 0), 0), ici = Math.max(0, Math.min(part, paye - 1 - ailleurs));
    return { ...o, refundAmount: ici, foisSuite: part - ici };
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

const COLONNES = 'id, stripe_payment_intent_id, customer_name, customer_email, amount_total, currency, quantity, ticket_tier_summary, event_name, payment_status, purchased_at';

/** Commandes payées, les plus récentes d'abord, toutes les pages (1000 lignes au plus par lecture). */
const lireCommandes = (supabase, filtre) => toutesLignes(() => filtre(supabase.from('event_orders').select(COLONNES))
    .eq('payment_status', 'paid')
    .order('purchased_at', { ascending: false })
    .order('id'));

const lireBillets = (supabase, commandes) => parPaquets(commandes.map(o => o.id), ids => toutesLignes(() => supabase
    .from('event_tickets')
    .select('order_id, ticket_code, ticket_id, event_name, event_date, ticket_tier_name, ticket_tier_amount, status')
    .in('order_id', ids)
    .order('ticket_code')));

/** Commandes qui ont un billet de cette soirée, quel que soit son nom le jour de l'achat (soirée renommée depuis). */
async function commandesParBillet(supabase, ticketId) {
    const lignes = await toutesLignes(() => supabase.from('event_tickets').select('ticket_code, order_id').eq('ticket_id', ticketId).order('ticket_code'));
    return parPaquets([...new Set(lignes.map(l => l.order_id).filter(Boolean))], ids => lireCommandes(supabase, q => q.in('id', ids)));
}

/** Achat simple de la soirée sous son ancien nom : la commande porte le même nom que ses billets (celle d'un pass porte le nom du pass). */
async function directesRenommees(supabase, commandes, ticketId) {
    const connus = new Set(listTicketDefinitions().map(d => d.name));
    const candidates = commandes.filter(o => !connus.has(o.event_name));
    const par = new Map();
    for (const b of await lireBillets(supabase, candidates)) par.set(b.order_id, [...(par.get(b.order_id) || []), b]);
    return candidates.filter(o => par.has(o.id) && par.get(o.id).every(b => b.ticket_id === ticketId && b.event_name === o.event_name));
}

/** Commandes de plusieurs articles qui contiennent cette soirée (seule ou par un pass), avec sa part du prix payé. */
async function commandesDuPanier(supabase, ticketDef, passes, parBillet) {
    const noms = [ticketDef, ...passes].map(d => d.name);
    const lots = await Promise.all(noms.map(nom => lireCommandes(supabase, q => q.like('event_name', `%${nom.replace(/[\\%_]/g, '\\$&')}%`))));
    const definitions = listTicketDefinitions();
    const commandes = [...new Map([...lots.flat(), ...parBillet].map(o => [o.id, o])).values()].filter(o => String(o.event_name).includes(', ') && !definitions.some(d => d.name === o.event_name));
    const parCommande = new Map();
    for (const b of await lireBillets(supabase, commandes)) parCommande.set(b.order_id, [...(parCommande.get(b.order_id) || []), b]);
    return commandes.map(o => {
        const parts = decouper(o, parCommande.get(o.id), definitions) || [];
        const tous = parts.flatMap(p => p.billets.map(b => ({ b, pass: p.evenement })));
        const siens = tous.filter(x => x.pass === ticketDef.id || memeSoiree(x.b, ticketDef.id));
        if (!siens.length) return null;
        const entiere = siens.length === tous.length;
        return { ...o, refundType: entiere ? 'full' : 'partial', refundAmount: entiere ? o.amount_total : siens.reduce((s, x) => s + x.b.valeur, 0), packageName: null };
    }).filter(Boolean);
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
    let commandesDirectes;
    try { commandesDirectes = await lireCommandes(supabase, q => q.eq('event_name', ticketDef.name)); } catch (directError) {
        console.error('admin-event-orders direct error:', directError);
        return json(500, { error: 'Failed to load orders.' });
    }

    /* même nom ≠ même soirée (2026/2027, deux brunchs) : on ne garde que les commandes dont un billet est bien de cette soirée */
    const nom = String(ticketDef.name || '').trim().toLowerCase();
    if (commandesDirectes.length && listTicketDefinitions().some(t => t.id !== ticketId && String(t.name || '').trim().toLowerCase() === nom)) {
        let billets;
        try { billets = await lireBillets(supabase, commandesDirectes); } catch (errBillets) {
            console.error('admin-event-orders tickets error:', errBillets);
            return json(500, { error: 'Failed to load orders.' });
        }
        const bonnes = new Set(billets.filter(b => memeSoiree(b, ticketId)).map(b => b.order_id));
        commandesDirectes = commandesDirectes.filter(o => bonnes.has(o.id));
    }

    /* soirée renommée depuis : ses ventes d'avant portent l'ancien nom */
    let parBillet;
    try {
        parBillet = await commandesParBillet(supabase, ticketId);
        const vues = new Set(commandesDirectes.map(o => o.id));
        commandesDirectes = commandesDirectes.concat((await directesRenommees(supabase, parBillet, ticketId)).filter(o => !vues.has(o.id)));
    } catch (errRenommees) {
        console.error('admin-event-orders renamed event error:', errRenommees);
        return json(500, { error: 'Failed to load orders.' });
    }

    // Partial refund orders — bought a package that includes this event
    const passes = listTicketDefinitions().filter(t => (soireesIncluses(t.id) || []).includes(ticketId));
    const packageNames = passes.map(p => p.name);
    let packageOrders;
    try { packageOrders = packageNames.length ? await lireCommandes(supabase, q => q.in('event_name', packageNames)) : []; } catch (packageError) {
        console.error('admin-event-orders package error:', packageError);
        return json(500, { error: 'Failed to load package orders.' });
    }

    /* Pass « au choix » (3X, Elite) : seulement les commandes qui ont choisi cette soirée ; part = prix ÷ (soirées × quantité) × billets de la soirée. */
    const auChoix = listTicketDefinitions().filter(t => !passes.includes(t) && (choixDuPass(t.id)?.soirees || []).includes(ticketId));
    let rawChoix = [];
    if (auChoix.length) {
        let cmdChoix, billetsChoix;
        try {
            cmdChoix = await lireCommandes(supabase, q => q.in('event_name', auChoix.map(p => p.name)));
            billetsChoix = await lireBillets(supabase, cmdChoix);
        } catch (err) {
            console.error('admin-event-orders choice-pass error:', err);
            return json(500, { error: 'Failed to load package orders.' });
        }
        const parCommande = new Map();
        for (const b of billetsChoix) if (b.ticket_id === ticketId) parCommande.set(b.order_id, (parCommande.get(b.order_id) || 0) + 1);
        rawChoix = cmdChoix.filter(o => parCommande.has(o.id)).map(o => {
            const pass = auChoix.find(p => p.name === o.event_name);
            const unites = choixDuPass(pass.id).nombre * Math.max(Number(o.quantity) || 1, 1);
            return { ...o, refundType: 'partial', refundAmount: Math.round((o.amount_total || 0) / unites) * parCommande.get(o.id), packageName: nomAffiche(noms, pass.id, o.event_name) };
        });
    }

    /* Panier de plusieurs soirées : une seule commande, aux noms séparés par « , ». Chaque soirée n'en rembourse que sa part. */
    let rawPanier;
    try { rawPanier = await commandesDuPanier(supabase, ticketDef, [...passes, ...auChoix], parBillet); } catch (err) {
        console.error('admin-event-orders cart error:', err);
        return json(500, { error: 'Failed to load orders.' });
    }

    const rawFull = commandesDirectes.map(o => ({
        ...o, refundType: 'full', refundAmount: o.amount_total, packageName: null
    })).concat(rawPanier.filter(o => o.refundType === 'full'));

    const rawPartial = packageOrders.map(o => {
        const pass = passes.find(p => p.name === o.event_name);
        return {
            ...o, refundType: 'partial',
            refundAmount: partDuPass(ticketId, pass, o.amount_total),
            packageName: nomAffiche(noms, pass && pass.id, o.event_name)
        };
    }).concat(rawChoix, rawPanier.filter(o => o.refundType === 'partial'));

    const lireTraces = lireRemboursements(supabase).catch(err => { console.error('admin-event-orders: historique des remboursements non lu', err.message); return new Map(); });
    let fois;
    try { fois = await suiviFois.lire(supabase); } catch (err) {
        console.error('admin-event-orders: installments not read', err.message);
        return json(500, { error: 'Failed to load orders.' });
    }

    // Remboursé réel chez Stripe, 5 commandes à la fois (limite de débit Stripe)
    const traces = await lireTraces, rendues = o => (traces.get(o.stripe_payment_intent_id) || []).filter(r => r.soiree && r.soiree !== ticketId);
    const lus = await enrichWithRefundStatus([...rawFull, ...rawPartial.map(o => partEnPlusieursFois(o, fois, rendues(o)))], stripe);
    const tout = lus.map(o => ({ ...o, remboursements: traces.get(o.stripe_payment_intent_id) || [] }));
    const fullRefundOrders = tout.slice(0, rawFull.length), partialRefundOrders = tout.slice(rawFull.length);

    return json(200, {
        eventName: nomAffiche(noms, ticketId, ticketDef.name),
        fullRefundOrders,
        partialRefundOrders
    });
};
