const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');

const { creerStripe } = require('./lib/stripe');
const amb = require('./lib/ambassadeurs-site');
const { nomsSoirees, nomAffiche } = require('./lib/noms-soirees');
const { getTicketDefinition, listTicketDefinitions } = require('./lib/ticket-catalog');
const { passDuBillet, valeurDuBillet, nomsDe, parPaquets } = require('./lib/commande-multiple');
const { toutesLignes } = require('./lib/lignes');
const { chargerBilletsSite } = require('./lib/site-tickets');

const ANNULE = new Set(['refunded', 'cancelled']);
// Commissions (Scout, Elite rétroactif) et remise des codes promo : Réglages › Ambassadeurs de l'admin.

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

function calcCommission(sales, tier) {
    const r = amb.reglageAmbassadeurs();
    const rate = (tier === 'elite' ? r.commission_elite : r.commission_scout) / 100;
    const totalPaid = sales.reduce((s, sale) => s + (sale.amount_paid_cents || 0), 0);
    return Math.round(totalPaid * rate);
}

/** Commandes et billets derrière les ventes ; ventes manuelles ou commande introuvable : absentes. Lève si la base échoue :
 *  une commission calculée sans les remboursements serait trop haute. */
async function commandesDesVentes(supabase, ventes) {
    const sessions = [...new Set(ventes.map(v => v.stripe_session_id).filter(s => s && !/^manual_/.test(s)))];
    const commandes = await parPaquets(sessions, l => toutesLignes(() => supabase.from('event_orders').select('id, stripe_session_id, event_name').in('stripe_session_id', l).order('id')));
    const billets = await parPaquets(commandes.map(c => c.id), l => toutesLignes(() => supabase.from('event_tickets')
        .select('order_id, ticket_code, ticket_id, ticket_tier_name, ticket_tier_amount, status').in('order_id', l).order('id')));
    return new Map(commandes.map(c => [c.stripe_session_id, { ...c, billets: billets.filter(b => b.order_id === c.id) }]));
}

/** Noms actuels des soirées achetées ; '' si inconnus (le texte enregistré reste affiché). */
const nomsDesBillets = (noms, billets) => [...new Set(billets.filter(b => b.ticket_id)
    .map(b => nomAffiche(noms, b.ticket_id, getTicketDefinition(b.ticket_id)?.name)).filter(Boolean))].join(', ');

/** Vente sans ses billets remboursés : ils ne comptent ni pour la commission ni pour le niveau Elite. */
function sansRembourses(vente, commande) {
    const billets = commande ? commande.billets : [], rendus = billets.filter(b => ANNULE.has(b.status));
    if (!rendus.length) return vente;
    const noms = nomsDe(commande), definitions = listTicketDefinitions();
    const valeur = l => l.reduce((s, b) => s + valeurDuBillet(b, passDuBillet(b, noms, definitions)), 0);
    const total = valeur(billets), part = total ? valeur(rendus) / total : rendus.length / billets.length;
    const rendu = Math.round((vente.amount_paid_cents || 0) * part);
    return { ...vente, refunded_cents: rendu, tickets_count: Math.max(0, (vente.tickets_count || 0) - rendus.length),
        amount_paid_cents: (vente.amount_paid_cents || 0) - rendu, discount_amount_cents: Math.round((vente.discount_amount_cents || 0) * (1 - part)) };
}

exports.handler = async function(event) {
    const admin = await requireRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });

    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });

    await amb.chargerAmbassadeurs();

    if (event.httpMethod === 'GET') {
        const params = event.queryStringParameters || {};
        let query = supabase
            .from('ambassador_applications')
            .select('id, first_name, last_name, email, instagram_handle, city, why, how_heard, referral_code, discount_code, tier, status, tickets_sold, commission_earned_cents, notes, created_at, updated_at')
            .order('created_at', { ascending: false });

        if (params.status && ['pending', 'approved', 'rejected'].includes(params.status)) {
            query = query.eq('status', params.status);
        }

        const { data, error } = await query;
        if (error) {
            console.error('admin ambassadors GET error:', error);
            return json(500, { error: 'Failed to load ambassadors.' });
        }

        const ambassadors = data || [];

        // Batch-fetch all sales for these ambassadors
        let salesByAmbassador = {};
        if (ambassadors.length) {
            const ids = ambassadors.map(a => a.id);
            let allSales, commandes;
            try {
                await chargerBilletsSite();
                allSales = await parPaquets(ids, l => toutesLignes(() => supabase
                .from('ambassador_sales')
                .select('id, ambassador_id, discount_code, stripe_session_id, customer_name, customer_email, event_names, tickets_count, amount_paid_cents, amount_before_discount_cents, discount_amount_cents, purchased_at')
                .in('ambassador_id', l)
                .order('purchased_at', { ascending: false })
                .order('id')));
                commandes = await commandesDesVentes(supabase, allSales);
            } catch (err) {
                console.error('admin ambassadors sales error:', err);
                return json(500, { error: 'Failed to load ambassadors.' });
            }

            const noms = await nomsSoirees();
            allSales.forEach(vente => {
                const commande = commandes.get(vente.stripe_session_id);
                const sale = { ...sansRembourses(vente, commande), ...(commande && nomsDesBillets(noms, commande.billets) ? { event_names: nomsDesBillets(noms, commande.billets) } : {}) };
                if (!salesByAmbassador[sale.ambassador_id]) salesByAmbassador[sale.ambassador_id] = [];
                salesByAmbassador[sale.ambassador_id].push(sale);
            });
        }

        const result = ambassadors.map(a => {
            const sales = salesByAmbassador[a.id] || [];
            const ticketsSold = sales.reduce((s, sale) => s + (sale.tickets_count || 0), 0);
            const tier = ticketsSold >= amb.reglageAmbassadeurs().seuil_elite ? 'elite' : 'scout';
            const commissionCents = calcCommission(sales, tier);
            const totalRevenueCents = sales.reduce((s, sale) => s + (sale.amount_paid_cents || 0), 0);
            const totalDiscountCents = sales.reduce((s, sale) => s + (sale.discount_amount_cents || 0), 0);
            return {
                ...a,
                tier,
                tickets_sold: ticketsSold,
                commission_earned_cents: commissionCents,
                total_revenue_cents: totalRevenueCents,
                total_discount_cents: totalDiscountCents,
                sales
            };
        });

        return json(200, { ambassadors: result });
    }

    if (event.httpMethod === 'POST') {
        let payload;
        try {
            payload = JSON.parse(event.body || '{}');
        } catch {
            return json(400, { error: 'Invalid request body.' });
        }

        const { id, action, discountCode, notes } = payload;

        if (!id)     return json(400, { error: 'id is required.' });
        if (!action) return json(400, { error: 'action is required.' });

        if (action === 'approve') {
            const { data: candidat, error: lecture } = await supabase
                .from('ambassador_applications')
                .select('id, first_name, email, status, discount_code')
                .eq('id', id)
                .maybeSingle();
            if (lecture) return json(500, { error: 'Failed to approve application.' });
            if (!candidat) return json(404, { error: 'Application not found.' });
            const code = String(discountCode || candidat.discount_code || amb.codePropose(candidat.first_name)).trim().toUpperCase();
            if (!amb.FORMAT_CODE.test(code)) return json(400, { error: 'Discount code: 3 to 30 letters, digits, - or _.' });
            const deja = candidat.status === 'approved' && candidat.discount_code === code;
            /* code changé pour un ambassadeur déjà approuvé : l'ancien sera désactivé chez Stripe */
            const ancien = candidat.status === 'approved' && candidat.discount_code && candidat.discount_code !== code ? candidat.discount_code : null;

            // 1. Code promo chez Stripe (réutilisé s'il existe). En cas d'échec, rien n'est approuvé.
            if (!deja) {
                if (!process.env.STRIPE_SECRET_KEY) return json(500, { error: 'Stripe is not configured.' });
                try {
                    await amb.codePromoStripe(creerStripe(), code, id);
                } catch (err) {
                    console.error('ambassador promo code error:', err.message);
                    if (err.code === 'code_pris') return json(409, { error: err.message });
                    return json(502, { error: `Stripe refused the discount code: ${err.message}` });
                }
            }

            const { error } = await supabase
                .from('ambassador_applications')
                .update({
                    status: 'approved',
                    discount_code: code,
                    notes: notes || null,
                    updated_at: new Date().toISOString()
                })
                .eq('id', id);

            if (error) {
                console.error('ambassador approve error:', error);
                return json(500, { error: 'Failed to approve application.' });
            }

            // Code changé pour un ambassadeur déjà approuvé : l'ancien code Stripe ne doit plus servir.
            let oldCodeDisabled;
            if (ancien) {
                try { oldCodeDisabled = (await amb.desactiverCode(creerStripe(), ancien, id)) > 0; }
                catch (err) { oldCodeDisabled = false; console.error('ambassador old code disable error:', err.message); }
            }

            // 2. E-mail de bienvenue, une seule fois ; un échec d'envoi n'annule pas l'approbation.
            let emailSent = false;
            if (!deja && candidat.email) {
                try { emailSent = await amb.envoyerBienvenue({ email: candidat.email, prenom: candidat.first_name, code, remise: await amb.remiseReelle(creerStripe()) }); }
                catch (err) { console.error('ambassador welcome email error:', err.message); }
            }
            return json(200, { ok: true, discountCode: code, emailSent, ...(ancien ? { oldCodeDisabled } : {}) });
        }

        if (action === 'reject') {
            const { data: avant } = await supabase.from('ambassador_applications').select('status, discount_code').eq('id', id).maybeSingle();
            // Ambassadeur approuvé puis rejeté : son code promo ne doit plus donner de remise.
            let codeDisabled;
            if (avant?.status === 'approved' && avant.discount_code && process.env.STRIPE_SECRET_KEY) {
                try { codeDisabled = (await amb.desactiverCode(creerStripe(), avant.discount_code, id)) > 0; }
                catch (err) { codeDisabled = false; console.error('ambassador code disable error:', err.message); }
            }
            const { error } = await supabase
                .from('ambassador_applications')
                .update({
                    status: 'rejected',
                    notes: notes || null,
                    updated_at: new Date().toISOString()
                })
                .eq('id', id);

            if (error) {
                console.error('ambassador reject error:', error);
                return json(500, { error: 'Failed to reject application.' });
            }
            return json(200, { ok: true, ...(codeDisabled === undefined ? {} : { codeDisabled }) });
        }

        // Manually add an offline sale (e.g. cash-at-door tracked manually)
        if (action === 'add_manual_sale') {
            const { eventName, ticketsCount, amountPaidCents, discountCode: code } = payload;
            if (!eventName) return json(400, { error: 'eventName is required.' });
            const count = parseInt(ticketsCount, 10) || 1;
            const amount = parseInt(amountPaidCents, 10) || 0;

            const { error } = await supabase
                .from('ambassador_sales')
                .insert({
                    ambassador_id: id,
                    discount_code: (code || 'MANUAL').toUpperCase(),
                    stripe_session_id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    event_names: eventName,
                    tickets_count: count,
                    amount_paid_cents: amount,
                    amount_before_discount_cents: amount,
                    discount_amount_cents: 0,
                    purchased_at: new Date().toISOString()
                });

            if (error) {
                console.error('ambassador add_manual_sale error:', error);
                return json(500, { error: 'Failed to add sale.' });
            }
            return json(200, { ok: true });
        }

        if (action === 'update_notes') {
            const { error } = await supabase
                .from('ambassador_applications')
                .update({ notes: notes || null, updated_at: new Date().toISOString() })
                .eq('id', id);

            if (error) return json(500, { error: 'Failed to update notes.' });
            return json(200, { ok: true });
        }

        return json(400, { error: `Unknown action: ${action}` });
    }

    return json(405, { error: 'Method not allowed' });
};
