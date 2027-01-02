// Billets d'une commande remboursée : ils ne sont plus valables (contrôle à l'entrée, billet public, stocks).
// N'écrit que des lignes existantes (statut « refunded ») ; aucune table créée ni modifiée.
const { memeSoiree, listTicketDefinitions } = require('./ticket-catalog');
const { decouper } = require('./commande-multiple');

/** Annule les billets de la commande payée par `paymentIntentId`.
 *  Avec `ticketId` : seulement ceux de cette soirée (soirée annulée dans un pass). Sans : toute la commande, et ses places.
 *  Renvoie le nombre de billets annulés ; lève une erreur si la base échoue. */
async function annulerBilletsRembourses(supabase, { paymentIntentId, ticketId = null }) {
    if (!supabase || !paymentIntentId) return 0;
    const { data: commandes, error: lecture } = await supabase
        .from('event_orders')
        .select('id, stripe_session_id, event_name, amount_total')
        .eq('stripe_payment_intent_id', paymentIntentId);
    if (lecture) throw lecture;
    let total = 0;
    for (const commande of commandes || []) {
        const { data: billets, error: lectureBillets } = await supabase
            .from('event_tickets')
            .select('ticket_code, ticket_id, event_name, event_date, ticket_tier_name, ticket_tier_amount, status')
            .eq('order_id', commande.id);
        if (lectureBillets) throw lectureBillets;
        /* pass pris avec d'autres billets : ses billets portent le nom des soirées, pas le sien */
        const duPass = ticketId && (decouper(commande, billets, listTicketDefinitions()) || []).find(p => p.evenement === ticketId);
        const duPassCodes = new Set(duPass ? duPass.billets.map(b => b.ticket_code) : []);
        const codes = (billets || []).filter(b => b.status === 'valid' && (!ticketId || memeSoiree(b, ticketId) || duPassCodes.has(b.ticket_code))).map(b => b.ticket_code);
        if (codes.length) {
            const { error } = await supabase
                .from('event_tickets')
                .update({ status: 'refunded', updated_at: new Date().toISOString() })
                .in('ticket_code', codes);
            if (error) throw error;
            total += codes.length;
        }
        if (!ticketId && commande.stripe_session_id) {
            /* part d'un groupe : sa place est réservée sous « grp_… », retrouvée par la session qui l'a payée */
            const { data: parts, error: lectureParts } = await supabase.from('app_settings').select('key')
                .like('key', 'site:groupe-session:%').eq('value', commande.stripe_session_id);
            if (lectureParts) throw lectureParts;
            const { error } = await supabase
                .from('event_ticket_reservations')
                .update({ status: 'refunded', updated_at: new Date().toISOString() })
                .in('stripe_session_id', [commande.stripe_session_id, ...(parts || []).map(p => 'grp_' + p.key.split(':').pop())]);
            if (error) throw error;
        }
        /* soirées comptées pour le parrain qui a invité ce client : elles ne comptent plus */
        if (commande.stripe_session_id && (codes.length || !ticketId)) await require('./invitations').retirerVente(supabase, commande.stripe_session_id, ticketId ? codes.length : null);
    }
    return total;
}

/** Déjà remboursé (centimes) d'un PaymentIntent lu avec expand: ['latest_charge'] ; null si Stripe ne le dit pas (jamais 0 par défaut).
 *  Le montant est sur le paiement (charge) : un PaymentIntent n'a pas de champ « amount_refunded ». */
function dejaRembourse(paymentIntent) {
    const n = paymentIntent && paymentIntent.latest_charge && paymentIntent.latest_charge.amount_refunded;
    return Number.isInteger(n) ? n : null;
}

module.exports = { annulerBilletsRembourses, dejaRembourse };
