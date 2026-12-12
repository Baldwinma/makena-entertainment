const { chargerBilletsSite } = require('./lib/site-tickets'); // billets ajoutés dans l'admin du site
const { getSupabase } = require('./lib/supabase');
const { listAvailability } = require('./lib/tier-availability');

/* Succès : partagé 15 s au CDN (un pic de visites = une lecture de la base), jamais gardé par le navigateur.
   Le paiement revérifie toujours le stock côté serveur (create-checkout-session). */
const CACHE_OK = {
    'Cache-Control': 'public, max-age=0, must-revalidate',
    'Netlify-CDN-Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30'
};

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
        return json(200, { events: events.filter(Boolean) });
    } catch (error) {
        console.error('Ticket availability error:', error);
        return json(500, { error: 'Unable to load ticket availability.' });
    }
};
