// Vue d'ensemble des ventes (écran Ventes de l'admin) : totaux, ventes par jour sur 30 jours, classement des soirées
// et dernières commandes. Lit seulement les commandes payées (event_orders) : aucun appel à Stripe, réponse rapide.
// Montants bruts encaissés : les remboursements se lisent dans le détail d'une soirée (admin-event-orders).
const { chargerBilletsSite } = require('./lib/site-tickets');
const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const { listTicketDefinitions } = require('./lib/ticket-catalog');

const JOURS = 30;
const RECENTES = 8;
const JOUR_MS = 86400000;

function json(statusCode, body) {
    return { statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) };
}

const jourDe = iso => String(iso || '').slice(0, 10);

/** lignes : commandes payées ; ids : nom de soirée → identifiant du billet (pour ouvrir son détail). */
function resumer(lignes, { maintenant = Date.now(), ids = {} } = {}) {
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
        const s = soirees.get(nom) || { nom, id: ids[nom] || null, revenu: 0, commandes: 0, billets: 0 };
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
            .map(o => ({ id: o.id, nom: o.customer_name || '', email: o.customer_email || '', soiree: o.event_name || '', id_soiree: ids[o.event_name] || null, montant: Number(o.amount_total) || 0, billets: Number(o.quantity) || 0, date: o.purchased_at })),
    };
}

exports.handler = async function(event) {
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
    const admin = await requireRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    await chargerBilletsSite();
    try {
        const lignes = await toutesLignes(() => supabase.from('event_orders')
            .select('id, customer_name, customer_email, amount_total, currency, quantity, event_name, purchased_at')
            .eq('payment_status', 'paid')
            .order('purchased_at', { ascending: false })
            .order('id', { ascending: true }));
        const ids = Object.fromEntries(listTicketDefinitions().map(t => [t.name, t.id]));
        return json(200, resumer(lignes, { ids }));
    } catch (err) {
        console.error('admin-sales-summary: lecture des commandes impossible', err.message);
        return json(500, { error: 'Could not read the orders.' });
    }
};

exports.resumer = resumer;
