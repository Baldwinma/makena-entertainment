// Vue d'ensemble des ventes (écran Ventes de l'admin) : totaux, ventes par jour sur 30 jours, classement des soirées
// et dernières commandes. Lit les commandes payées (event_orders) ; Stripe n'est relu que pour les paiements en plusieurs fois, au plus toutes les 10 minutes.
// Montants bruts encaissés, paiements en plusieurs fois compris : les remboursements se lisent dans le détail d'une soirée (admin-event-orders).
const { chargerBilletsSite } = require('./lib/site-tickets');
const { nomsSoirees } = require('./lib/noms-soirees');
const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const { listTicketDefinitions } = require('./lib/ticket-catalog');
const { normaliser, fusionnerPages } = require('./lib/ventes-tableau');
const promo = require('./lib/codes-promo');
const sourcePub = require('./lib/source-pub');
const { chargerSejours, nomsSejours } = require('./lib/trips');
const { lireRemboursements } = require('./lib/journal');
const rendusSejour = require('./lib/rendus-sejour');
const { fetchRates } = require('./lib/currency');
const { emailsDeTest } = require('./lib/agent-ventes');
const suivi = require('./lib/suivi-fois');
const { creerStripe } = require('./lib/stripe');

const JOURS = 30;
const RECENTES = 8;
const JOUR_MS = 86400000;

function json(statusCode, body) {
    return { statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) };
}

const jourDe = iso => String(iso || '').slice(0, 10);

/** lignes : commandes payées ; ids : nom de soirée → identifiant du billet (pour ouvrir son détail). */
function resumer(lignes, { maintenant = Date.now(), ids = {}, noms = new Map() } = {}) {
    const nomDe = n => (ids[n] && noms.get(ids[n])) || n; /* soirée renommée : nom actuel */
    const fin = new Date(new Date(maintenant).toISOString().slice(0, 10) + 'T00:00:00Z').getTime();
    const jours = Array.from({ length: JOURS }, (_, i) => new Date(fin - (JOURS - 1 - i) * JOUR_MS).toISOString().slice(0, 10));
    const parJour = new Map(jours.map(j => [j, { jour: j, revenu: 0, billets: 0 }]));
    const debut = jours[0], debutPrec = new Date(fin - (2 * JOURS - 1) * JOUR_MS).toISOString().slice(0, 10);
    const soirees = new Map(), acheteurs = new Set(), devises = new Map();
    let revenu = 0, billets = 0, revenu30 = 0, revenuPrec = 0;
    for (const o of lignes) {
        const m = Number(o.amount_total) || 0, q = Number(o.quantity) || 0, j = jourDe(o.purchased_at);
        revenu += m; billets += q;
        if (o.customer_email) acheteurs.add(String(o.customer_email).trim().toLowerCase());
        if (o.currency) devises.set(o.currency, (devises.get(o.currency) || 0) + 1);
        const d = parJour.get(j);
        if (d) { d.revenu += m; d.billets += q; }
        if (j >= debut) revenu30 += m; else if (j >= debutPrec) revenuPrec += m;
        const nom = o.event_name || '—';
        const s = soirees.get(nom) || { nom: nomDe(nom), id: ids[nom] || null, revenu: 0, commandes: 0, billets: 0 };
        s.revenu += m; s.commandes += 1; s.billets += q;
        soirees.set(nom, s);
    }
    const devise = [...devises].sort((a, b) => b[1] - a[1])[0]?.[0] || 'usd';
    return {
        totaux: { revenu, commandes: lignes.length, billets, panier: lignes.length ? Math.round(revenu / lignes.length) : 0, acheteurs: acheteurs.size, devise },
        tendance: { revenu30, revenuPrec },
        parJour: [...parJour.values()],
        parSoiree: [...soirees.values()].sort((a, b) => b.revenu - a.revenu),
        recentes: [...lignes].sort((a, b) => String(b.purchased_at).localeCompare(String(a.purchased_at))).slice(0, RECENTES)
            .map(o => ({ id: o.id, nom: o.customer_name || '', email: o.customer_email || '', soiree: nomDe(o.event_name || ''), id_soiree: ids[o.event_name] || null, montant: Number(o.amount_total) || 0, billets: Number(o.quantity) || 0, date: o.purchased_at })),
    };
}

/** Pages destination publiées : contenu de la base (site:page:en:id), sinon celui du dépôt (page jamais modifiée). */
async function pagesPubliees(supabase) {
    const { data: idx, error } = await supabase.from('app_settings').select('value').eq('key', 'site:index').maybeSingle();
    if (error) throw error;
    /* pages du dépôt (jamais modifiées dans l'admin) : si le module manque, seules les pages de la base comptent */
    const { INDEX = [], DEFAUTS = {} } = await import('./lib/site/defauts.gen.mjs').catch(err => { console.error('pages du dépôt non chargées :', err.message); return {}; });
    let index = null;
    try { index = JSON.parse(idx?.value || 'null'); } catch { index = null; }
    const ids = fusionnerPages({ index, INDEX, DEFAUTS: new Proxy({}, { get: () => ({}) }) }).map(p => p._id);
    const contenus = new Map();
    if (ids.length) {
        const { data, error: e2 } = await supabase.from('app_settings').select('key, value').in('key', ids.map(id => `site:page:en:${id}`));
        if (e2) throw e2;
        for (const l of data || []) { try { contenus.set(l.key.slice('site:page:en:'.length), JSON.parse(l.value)); } catch { /* contenu illisible : celui du dépôt */ } }
    }
    return fusionnerPages({ index, contenus, INDEX, DEFAUTS });
}

/** Lectures du tableau de bord (filtres, destinations, codes, voyages), toutes en même temps ; null si une lecture échoue
 *  (la vue simple reste). Lancées en parallèle des commandes : l'écran Ventes n'attend plus chaque étape l'une après l'autre. */
async function lireTableau(supabase) {
    try {
        const [lus, r, invitations] = await Promise.all([Promise.all([
            pagesPubliees(supabase),
            toutesLignes(() => supabase.from('event_tickets').select('order_id, ticket_code, ticket_id, ticket_tier_id, ticket_tier_name, ticket_tier_amount, status, checked_in').order('order_id', { ascending: true }).order('ticket_code', { ascending: true })),
            toutesLignes(() => supabase.from('ambassador_sales').select('stripe_session_id, discount_code, discount_amount_cents').order('stripe_session_id', { ascending: true })),
            toutesLignes(() => supabase.from('ambassador_applications').select('id, first_name, last_name, discount_code').order('id', { ascending: true })),
            toutesLignes(() => supabase.from('trip_bookings').select('id, booking_ref, trip_id, price_per_person, guest_count, deposit_total, payment_status, payment_type, balance_paid_total, balance_total, balance_payment_status, primary_first_name, primary_last_name, primary_email, created_at, paid_at').order('created_at', { ascending: false }).order('id', { ascending: true })),
            toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', `${promo.PREFIXE_USAGE}%`).order('key', { ascending: true })),
            promo.lireCodes(supabase),
            toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', `${sourcePub.PREFIXE}%`).order('key', { ascending: true })),
            rendusSejour.lire(supabase),
            lireRemboursements(supabase),
            chargerSejours().catch(() => {}),
        ]),
        /* taux du jour (repli fixe si le service ne répond pas) : l'écran affiche tout dans une seule devise */
        fetchRates(),
        /* liens d'invitation (Réglages › Invitations) : jamais bloquant pour le tableau */
        require('./lib/invitations').bilan(supabase).catch(err => { console.error('admin-sales-summary: liens d’invitation non lus', err.message); return []; })]);
        const [pages, billets, ventesAmb, ambassadeurs, reservations, promoUsages, codesPromo, sources, rendusSejours, remboursements] = lus;
        return { pages, billets, ventesAmb, ambassadeurs, reservations, promoUsages, codesPromo, sources, rendusSejours, remboursements, taux: { usd: 1, eur: Number(r.EUR) || 0.92 }, invitations };
    } catch (err) {
        console.error('admin-sales-summary: tableau de bord incomplet', err.message);
        return null;
    }
}

/** Achats de test (adresses de la variable Netlify SALES_TEST_EMAILS) retirés des chiffres ; `tests` : combien. */
function sansTests({ commandes, reservations }, adresses) {
    const liste = emailsDeTest(adresses);
    const garder = champ => x => !liste.has(String(x[champ] || '').trim().toLowerCase());
    const c = commandes.filter(garder('customer_email')), r = (reservations || []).filter(garder('primary_email'));
    return { commandes: c, reservations: r, tests: commandes.length - c.length + (reservations || []).length - r.length };
}

/** Tableau de bord calculé avec les commandes et les noms actuels ; null si ses lectures ont échoué. */
function tableau(lu, commandes, noms) {
    if (!lu) return null;
    try {
        const { taux, invitations, ...d } = lu;
        const sejours = nomsSejours();
        return { ...normaliser({ definitions: listTicketDefinitions(), ...d, commandes, sejours, noms }), taux, invitations };
    } catch (err) {
        console.error('admin-sales-summary: tableau de bord incomplet', err.message);
        return null;
    }
}

exports.handler = async function(event) {
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
    const admin = await requireRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    /* tout est lu en même temps : catalogue des billets, commandes, noms actuels et données du tableau de bord */
    const [, commandes, noms, lu, suites, rendus] = await Promise.all([
        chargerBilletsSite(),
        toutesLignes(() => supabase.from('event_orders')
            .select('id, stripe_session_id, stripe_payment_intent_id, customer_name, customer_email, amount_total, currency, quantity, event_name, purchased_at')
            .eq('payment_status', 'paid')
            .order('purchased_at', { ascending: false })
            .order('id', { ascending: true })).then(lignes => ({ lignes }), erreur => ({ erreur })),
        nomsSoirees(), /* soirées et pass renommés dans l'admin : nom actuel */
        lireTableau(supabase),
        /* paiements en plusieurs fois : ce qui a été prélevé après le premier paiement (traces, Stripe relu au plus toutes les 10 minutes) */
        (process.env.STRIPE_SECRET_KEY ? suivi.aJour(supabase, creerStripe) : suivi.lire(supabase)).catch(err => { console.error('admin-sales-summary: paiements en plusieurs fois non lus', err.message); return new Map(); }),
        suivi.lireRendus(supabase).catch(err => { console.error('admin-sales-summary: sommes rendues non lues', err.message); return new Map(); }),
    ]);
    try {
        if (commandes.erreur) throw commandes.erreur;
        const { commandes: lignes, reservations, tests } = sansTests({ commandes: suivi.avecSuites(commandes.lignes, suites, rendus), reservations: lu?.reservations }, process.env.SALES_TEST_EMAILS);
        const ids = Object.fromEntries(listTicketDefinitions().map(t => [t.name, t.id]));
        const t = tableau(lu && { ...lu, reservations }, lignes, noms);
        return json(200, { ...resumer(lignes, { ids, noms }), tableau: t && { ...t, tests } });
    } catch (err) {
        console.error('admin-sales-summary: lecture des commandes impossible', err.message);
        return json(500, { error: 'Could not read the orders.' });
    }
};

exports.resumer = resumer;
exports.sansTests = sansTests;
