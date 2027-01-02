// Admin Ventes → Clients → Plusieurs fois : chaque client qui paie en plusieurs fois, lu chez Stripe (payé, reste,
// prochaine date, carte refusée), avec le nom et le billet de sa commande. Lecture seule : aucun prélèvement d'ici.
const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { creerStripe } = require('./lib/stripe');
const { toutesLignes } = require('./lib/lignes');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { listTicketDefinitions } = require('./lib/ticket-catalog');
const { nomsSoirees } = require('./lib/noms-soirees');
const { emailsDeTest } = require('./lib/agent-ventes');
const { billetParNom } = require('./lib/ventes-tableau');
const suivi = require('./lib/suivi-fois');

const LOT = 100;
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

/** Commandes des plans : Map(paiement → commande). Illisibles : les noms gardés chez Stripe suffisent. */
async function commandesDe(supabase, ids) {
    try {
        const lots = Array.from({ length: Math.ceil(ids.length / LOT) }, (_, i) => ids.slice(i * LOT, (i + 1) * LOT));
        const lues = await Promise.all(lots.map(l => toutesLignes(() => supabase.from('event_orders').select('id, stripe_payment_intent_id, customer_name, customer_email, event_name, purchased_at').in('stripe_payment_intent_id', l).order('id', { ascending: true }))));
        return new Map(lues.flat().map(o => [o.stripe_payment_intent_id, o]));
    } catch (e) { console.error('admin-paiements-fois : commandes non lues', e && e.message); return new Map(); }
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
    if (!(await requireRole(event, 'gestion'))) return json(401, { error: 'Unauthorized' });
    const supabase = getSupabase();
    if (!supabase || !process.env.STRIPE_SECRET_KEY) return json(500, { error: 'Server not configured.' });
    try {
        const [pis, noms] = await Promise.all([suivi.lister(creerStripe()), nomsSoirees(), chargerBilletsSite()]);
        const plans = pis.map(suivi.resumer).filter(Boolean);
        const [commandes, rendus] = await Promise.all([commandesDe(supabase, plans.map(p => p.id)), suivi.lireRendus(supabase).catch(e => { console.error('admin-paiements-fois : sommes rendues non lues', e && e.message); return new Map(); }), suivi.noter(supabase, plans)]);
        const idDe = billetParNom(listTicketDefinitions());
        const tests = emailsDeTest(process.env.SALES_TEST_EMAILS);
        const liste = plans.map(p => {
            const o = commandes.get(p.id);
            /* nom actuel si la soirée ou le pass a été renommé ; plusieurs billets : « A, B » tel quel */
            /* « annulé » : le premier paiement a été rendu, même sans somme notée (avant ce suivi) */
            const rendu = Math.min(p.paye, rendus.get(p.id) ?? (p.etat === 'annule' ? p.echeances[0].montant : 0));
            return { ...p, paye: p.paye - rendu, rendu, commande: o?.id ?? null, nom: o?.customer_name || p.nom, email: p.email || o?.customer_email || '', billet: o ? noms.get(idDe(o.event_name, o.purchased_at)) || o.event_name || p.billet : p.billet };
        }).filter(p => !tests.has(p.email.trim().toLowerCase()));
        return json(200, { plans: liste, illisibles: pis.length - plans.length });
    } catch (e) {
        console.error('admin-paiements-fois : lecture Stripe impossible', e && e.message);
        return json(502, { error: 'Could not read the payments from Stripe.' });
    }
};
