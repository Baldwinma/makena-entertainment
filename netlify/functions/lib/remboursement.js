// Billets d'une commande remboursée : ils ne sont plus valables (contrôle à l'entrée, billet public, stocks).
// N'écrit que des lignes existantes (statut « refunded ») ; aucune table créée ni modifiée.
const { memeSoiree, listTicketDefinitions, getTicketDefinition } = require('./ticket-catalog');
const { decouper } = require('./commande-multiple');

const COLONNES = 'ticket_code, ticket_id, event_name, event_date, ticket_tier_name, ticket_tier_amount, status';
/** Codes des billets d'une commande qui tiennent à cette soirée (ou à ce pass) ; `duPass` : ceux du pass. */
function codesDe(commande, billets, ticketId) {
    /* pass pris avec d'autres billets : ses billets portent le nom des soirées, pas le sien */
    const part = (decouper(commande, billets, listTicketDefinitions()) || []).find(p => p.evenement === ticketId);
    const duPass = new Set(part ? part.billets.map(b => b.ticket_code) : []);
    return { duPass, codes: new Set((billets || []).filter(b => memeSoiree(b, ticketId) || duPass.has(b.ticket_code)).map(b => b.ticket_code)) };
}

/** La commande a-t-elle encore des billets valables pour autre chose que cette soirée ? */
async function resteAilleurs(supabase, paymentIntentId, ticketId) {
    const { data: commandes, error } = await supabase.from('event_orders').select('id, stripe_session_id, event_name, amount_total').eq('stripe_payment_intent_id', paymentIntentId);
    if (error) throw error;
    for (const c of commandes || []) {
        const { data: billets, error: e } = await supabase.from('event_tickets').select(COLONNES).eq('order_id', c.id);
        if (e) throw e;
        const { codes } = codesDe(c, billets, ticketId);
        if ((billets || []).some(b => b.status === 'valid' && !codes.has(b.ticket_code))) return true;
    }
    return false;
}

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
            .select(COLONNES)
            .eq('order_id', commande.id);
        if (lectureBillets) throw lectureBillets;
        const vises = ticketId && codesDe(commande, billets, ticketId), duPassCodes = vises ? vises.duPass : new Set();
        const codes = (billets || []).filter(b => b.status === 'valid' && (!vises || vises.codes.has(b.ticket_code))).map(b => b.ticket_code);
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
        /* pass rendu seul : son stock se compte sur ses réservations, sa place retourne en vente */
        const def = ticketId && getTicketDefinition(ticketId);
        if (def && def.compteParReservations && duPassCodes.size && commande.stripe_session_id) {
            const { error } = await supabase.from('event_ticket_reservations').update({ status: 'refunded', updated_at: new Date().toISOString() })
                .eq('stripe_session_id', commande.stripe_session_id).eq('ticket_id', ticketId);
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

module.exports = { annulerBilletsRembourses, resteAilleurs, dejaRembourse };
