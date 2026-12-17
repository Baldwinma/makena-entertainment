// Bouton Apply du panier : POST { items: [{ ticketId, quantity }], code } → remise et total (centimes), sans créer de paiement.
// Le paiement revérifie le même code avec les mêmes règles (lib/verifier-code).
const { chargerBilletsSite } = require('./lib/site-tickets');
const { getSupabase } = require('./lib/supabase');
const { creerStripe } = require('./lib/stripe');
const { getTicketDefinition } = require('./lib/ticket-catalog');
const { getAvailabilityForTicket } = require('./lib/tier-availability');
const { tropDEnvois, limiteEchecs, REPONSE_429 } = require('./lib/limite');
const { verifierCode } = require('./lib/verifier-code');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const ARTICLES_MAX = 30;
const codesFaux = limiteEchecs('code-panier', 15);

exports.handler = async function(event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    if (codesFaux.bloque(event) || tropDEnvois(event, 'code-panier', 60)) return REPONSE_429;
    let payload;
    try { payload = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }
    const items = Array.isArray(payload?.items) ? payload.items : null;
    const code = typeof payload?.code === 'string' ? payload.code.trim().toUpperCase().slice(0, 50) : '';
    if (!code) return json(400, { error: 'Enter a promo code.' });
    if (!items || !items.length || items.length > ARTICLES_MAX) return json(400, { error: 'Your cart is empty.' });
    await chargerBilletsSite();
    const supabase = getSupabase();
    if (!supabase || !process.env.STRIPE_SECRET_KEY) return json(500, { error: 'Checkout is not configured.' });
    try {
        const valides = [];
        let devise = null;
        for (const item of items) {
            const quantity = Number.parseInt(item?.quantity, 10);
            const ticket = getTicketDefinition(item?.ticketId);
            if (!ticket || !(quantity >= 1 && quantity <= 50)) return json(400, { error: 'Your cart has changed. Reload the page and try again.' });
            const dispo = await getAvailabilityForTicket(supabase, item.ticketId);
            if (!dispo?.activeTier) return json(400, { error: 'Your cart has changed. Reload the page and try again.' });
            devise = devise || String(dispo.activeTier.currency || ticket.currency || 'usd').toLowerCase();
            valides.push({ ticketId: item.ticketId, tier: dispo.activeTier, quantity });
        }
        const r = await verifierCode({ supabase, stripe: creerStripe(), code, items: valides, devise });
        if (r.refus) { codesFaux.echec(event); return json(400, { error: r.refus }); }
        return json(200, { code: r.code, type: r.type, remise: r.remise, sousTotal: r.sousTotal, frais: r.frais, total: r.total, devise });
    } catch (error) {
        console.error('Promo code check failed:', error.message);
        return json(503, { error: 'We couldn’t check this code. Please try again.' });
    }
};
