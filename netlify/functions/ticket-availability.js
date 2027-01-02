const { chargerBilletsSite } = require('./lib/site-tickets'); // billets ajoutés dans l'admin du site
const { getSupabase } = require('./lib/supabase');
const { listAvailability } = require('./lib/tier-availability');
const { soireesIncluses, venteFermee } = require('./lib/ticket-catalog');

/* Succès : partagé 15 s au CDN (un pic de visites = une lecture de la base), jamais gardé par le navigateur.
   Le paiement revérifie toujours le stock côté serveur (create-checkout-session). */
const CACHE_OK = {
    'Cache-Control': 'public, max-age=0, must-revalidate',
    'Netlify-CDN-Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30'
};

/** Réponse publique : jamais de chiffres de vente ni de stock (concurrents, clients).
 *  Part restante de la release en cours arrondie à 5 % (affichée par les pass) et rang de popularité (1 = le plus vendu).
 *  fini : soirée passée. Date limite de la release en cours (fin, finAuj) seulement si une release suivante l'attend ; termine : fermée par sa date. */
const palier = t => ({ id: t.id, name: t.name, amount: t.amount, currency: t.currency, soldOut: t.soldOut, active: t.active, lowInventory: t.lowInventory, ...(t.termine ? { termine: true } : {}) });
/** Pass « toutes les soirées » : plus vendable dès qu'une de ses soirées est finie ou complète (le paiement le refuse). */
function passFermes(evs) {
    const par = new Map(evs.map(v => [v.ticketId, v]));
    return evs.map(v => {
        if (v.soldOut) return v;
        const pleines = (soireesIncluses(v.ticketId) || []).map(id => par.get(id)).filter(x => x && x.soldOut);
        if (!pleines.length) return v;
        return { ...v, soldOut: true, activeTier: null, tiers: (v.tiers || []).map(t => ({ ...t, active: false })), ...(pleines.some(x => x.passee) ? { passee: true } : {}) };
    });
}
function publique(liste) {
    const evs = passFermes(liste);
    const ventes = evs.map(v => ({ v, n: (v.tiers || []).reduce((s, t) => s + (Number(t.sold) || 0), 0) }))
        .filter(x => !x.v.soldOut && x.n > 0).sort((a, b) => b.n - a.n);
    const rang = new Map(ventes.map((x, i) => [x.v.ticketId, i + 1]));
    return evs.map(v => {
        const a = v.activeTier;
        const reste = a && a.capacity > 0 && a.remaining != null ? Math.min(100, Math.max(5, Math.round(a.remaining / a.capacity * 20) * 5)) : null;
        return {
            ticketId: v.ticketId,
            name: v.name,
            soldOut: v.soldOut,
            ...(v.passee ? { fini: true } : {}), /* soirée passée : ni « complet », ni liste d'attente */
            ...(venteFermee(v.ticketId) ? { ferme: true } : {}), /* page fermée ou pas encore en vente : le paiement serait refusé */
            tiers: (v.tiers || []).map(palier),
            activeTier: a ? { ...palier(a), reste, ...(a.fin ? { fin: a.fin, finAuj: a.finAuj } : {}) } : null,
            ...(rang.has(v.ticketId) ? { rang: rang.get(v.ticketId) } : {})
        };
    });
}

function json(statusCode, body) {
    return {
        statusCode,
        headers: {
            'Content-Type': 'application/json',
            ...(statusCode === 200 ? CACHE_OK : { 'Cache-Control': 'no-store' })
        },
        body: JSON.stringify(body)
    };
}

exports.handler = async function(event) {
    await chargerBilletsSite();
    if (event.httpMethod !== 'GET') {
        return json(405, { error: 'Method not allowed' });
    }

    const supabase = getSupabase();
    if (!supabase) {
        return json(500, { error: 'Supabase is not configured.' });
    }

    try {
        const events = await listAvailability(supabase);
        return json(200, { events: publique(events.filter(Boolean)) });
    } catch (error) {
        console.error('Ticket availability error:', error);
        return json(500, { error: 'Unable to load ticket availability.' });
    }
};
