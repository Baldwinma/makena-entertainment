// Fonction planifiée (netlify.toml, chaque jour de 9 h 17 à 14 h 17 UTC) : rappels, prélèvements, reçus, refus et annulations
// des paiements en plusieurs fois. Logique dans lib/echeances.js.
const { creerStripe } = require('./lib/stripe');
const { traiterEcheances } = require('./lib/echeances');

exports.handler = async function () {
    if (!process.env.STRIPE_SECRET_KEY) {
        console.error('paiement-echeances: STRIPE_SECRET_KEY missing');
        return { statusCode: 500, body: 'Server configuration error' };
    }
    const supabase = require('./lib/supabase').getSupabase();
    try {
        const r = await traiterEcheances({ stripe: creerStripe(), supabase });
        console.log('paiement-echeances:', JSON.stringify(r));
        return { statusCode: 200, body: JSON.stringify(r) };
    } catch (err) {
        console.error('paiement-echeances: run failed:', err && err.message);
        return { statusCode: 500, body: 'Run failed' };
    }
};
