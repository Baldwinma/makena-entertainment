// GET /.netlify/functions/agent-ventes : commandes payées du site pour la page Ventes de Makena Business.
// Accès par l'en-tête x-agent-token (variable Netlify SITE_AGENT_TOKEN, 24 caractères au moins).
// Achats de test : variable Netlify SALES_TEST_EMAILS (adresses séparées par des virgules). Détail : lib/agent-ventes.js.
const { traiter } = require('./lib/agent-ventes');

async function lire() {
    const { getSupabase } = require('./lib/supabase');
    const { toutesLignes } = require('./lib/lignes');
    const supabase = getSupabase();
    if (!supabase) throw new Error('base non configurée');
    const [commandes, billets] = await Promise.all([
        toutesLignes(() => supabase.from('event_orders')
            .select('id, purchased_at, customer_email, amount_total, currency, payment_status, quantity, event_name')
            .eq('payment_status', 'paid').order('id', { ascending: true })),
        toutesLignes(() => supabase.from('event_tickets').select('order_id, ticket_id, event_name, ticket_tier_amount, status')
            .order('order_id', { ascending: true }).order('ticket_code', { ascending: true })),
    ]);
    return { commandes, billets };
}

exports.handler = event => traiter(event, { lire });
