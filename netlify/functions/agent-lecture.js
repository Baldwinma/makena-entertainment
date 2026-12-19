// GET /.netlify/functions/agent-lecture : ventes payées par soirée pour les agents IA de Makena Business.
// Accès par l'en-tête x-agent-token, comparé à la variable Netlify SITE_AGENT_TOKEN (24 caractères au moins).
// Lecture seule, aucune donnée personnelle : voir lib/agent-lecture.js (segments = nombres de personnes).
const { traiter } = require('./lib/agent-lecture');
const { ensembleDesinscrits } = require('./lib/desinscription');

/** Lignes app_settings site:liste:* → [{ liste, email }] ; l'adresse sert au comptage des segments et ne sort jamais. */
function listesCourtes(lignes) {
    const r = [];
    for (const l of lignes) {
        try { const v = JSON.parse(l.value); if (v && typeof v.email === 'string' && typeof v.liste === 'string') r.push({ liste: v.liste, email: v.email }); } catch { /* ligne illisible ignorée */ }
    }
    return r;
}

async function lire() {
    const { getSupabase } = require('./lib/supabase');
    const { toutesLignes } = require('./lib/lignes');
    const { chargerBilletsSite } = require('./lib/site-tickets');
    const { listTicketDefinitions } = require('./lib/ticket-catalog');
    const supabase = getSupabase();
    if (!supabase) throw new Error('base non configurée');
    await chargerBilletsSite(); /* billets et releases créés dans l'admin */
    const [commandes, billets, listes, desinscrits] = await Promise.all([
        toutesLignes(() => supabase.from('event_orders').select('id, purchased_at, customer_email')
            .eq('payment_status', 'paid').order('id', { ascending: true })),
        toutesLignes(() => supabase.from('event_tickets').select('order_id, ticket_id, event_name, ticket_tier_id, ticket_tier_amount, status')
            .order('order_id', { ascending: true }).order('ticket_code', { ascending: true })),
        toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', 'site:liste:%').order('key', { ascending: true })),
        ensembleDesinscrits(), /* lève si illisible : traiter répond 500, jamais de comptes non filtrés */
    ]);
    return { definitions: listTicketDefinitions(), commandes, billets, listes: listesCourtes(listes), desinscrits };
}

exports.handler = event => traiter(event, { lire });
exports.lire = lire;
