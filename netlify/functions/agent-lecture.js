// GET /.netlify/functions/agent-lecture : ventes payées par soirée pour les agents IA de Makena Business.
// Accès par l'en-tête x-agent-token, comparé à la variable Netlify SITE_AGENT_TOKEN (24 caractères au moins).
// Lecture seule, aucune donnée personnelle : voir lib/agent-lecture.js.
const { traiter } = require('./lib/agent-lecture');

async function lire() {
    const { getSupabase } = require('./lib/supabase');
    const { toutesLignes } = require('./lib/lignes');
    const { chargerBilletsSite } = require('./lib/site-tickets');
    const { listTicketDefinitions } = require('./lib/ticket-catalog');
    const supabase = getSupabase();
    if (!supabase) throw new Error('base non configurée');
    await chargerBilletsSite(); /* billets et releases créés dans l'admin */
    const [commandes, billets] = await Promise.all([
        toutesLignes(() => supabase.from('event_orders').select('id, purchased_at')
            .eq('payment_status', 'paid').order('id', { ascending: true })),
        toutesLignes(() => supabase.from('event_tickets').select('order_id, ticket_id, event_name, ticket_tier_id, ticket_tier_amount, status')
            .order('order_id', { ascending: true }).order('ticket_code', { ascending: true })),
    ]);
    return { definitions: listTicketDefinitions(), commandes, billets };
}

exports.handler = event => traiter(event, { lire });
