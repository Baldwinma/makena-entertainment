// Aperçu public du paiement en plusieurs fois d'un panier (panier et barre de paiement du site) :
// POST { items: [{ ticketId, quantity }] } → { offert, fois, acompte, echeances, total, devise } (centimes).
// Acheteur aux États-Unis, billets en euros : { dollars: { total, base } } en plus (cents payés, centimes affichés).
// Prix de la release en cours et frais de carte comme au paiement ; les codes promo ne sont comptés qu'au paiement.
const { chargerBilletsSite } = require('./lib/site-tickets');
const { getSupabase } = require('./lib/supabase');
const { getTicketDefinition } = require('./lib/ticket-catalog');
const { getAvailabilityForTicket } = require('./lib/tier-availability');
const fp = require('./lib/paiement-fois');
const paiementDevise = require('./lib/paiement-devise');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const ARTICLES_MAX = 30;

exports.handler = async function(event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    let payload;
    try { payload = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }
    const items = Array.isArray(payload?.items) ? payload.items : null;
    if (!items || !items.length || items.length > ARTICLES_MAX) return json(400, { error: 'Invalid cart.' });
    await chargerBilletsSite();
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Supabase is not configured.' });
    try {
        const config = await fp.lireConfig(supabase);
        const avecRegle = new Set(config.regles.filter(r => r.actif).map(r => r.billet));
        const offrable = items.every(i => avecRegle.has(i?.ticketId)), americain = paiementDevise.estAmericain(event.headers, payload.tz);
        if (!offrable && !americain) return json(200, { offert: false });
        const articles = [];
        let devise = null;
        for (const item of items) {
            const quantite = Number.parseInt(item.quantity, 10);
            const ticket = getTicketDefinition(item.ticketId);
            if (!ticket || !(quantite >= 1 && quantite <= 50)) return json(400, { error: 'Invalid cart.' });
            const dispo = await getAvailabilityForTicket(supabase, item.ticketId);
            if (!dispo?.activeTier) return json(200, { offert: false });
            devise = devise || dispo.activeTier.currency || ticket.currency;
            if ((dispo.activeTier.currency || ticket.currency) !== devise) return json(200, { offert: false });
            articles.push({ ticketId: item.ticketId, quantite, montant: dispo.activeTier.amount, date: fp.premierJour(ticket.date) });
        }
        const sousTotal = articles.reduce((t, a) => t + a.montant * a.quantite, 0);
        const total = sousTotal + fp.fraisCarte(sousTotal);
        const enDollars = americain && await paiementDevise.versDollars({ supabase, headers: event.headers, fuseau: payload.tz, articles: articles.map(a => ({ ticketId: a.ticketId, devise })) });
        const net = enDollars ? articles.reduce((t, a) => t + enDollars(a.montant) * a.quantite, 0) : 0;
        const plus = enDollars ? { dollars: { total: net + fp.fraisCarte(net), base: total } } : {};
        const plan = offrable && fp.planCommande({ articles, total, config, aujourdhui: new Date().toISOString().slice(0, 10) });
        if (!plan) return json(200, { offert: false, ...plus });
        return json(200, { ...plus, offert: true, fois: plan.fois, acompte: plan.acompte, echeances: plan.echeances, total, devise: String(devise || 'usd').toLowerCase() });
    } catch (error) {
        console.error('Installments preview error:', error.message);
        return json(503, { error: 'Unable to load installments.' });
    }
};
