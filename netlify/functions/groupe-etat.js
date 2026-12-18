// Paiement groupé : état du groupe pour la page /groupe. GET ?g=<groupe>&t=<jeton> → vue publique (prénoms et statuts ;
// l'organisateur voit aussi les liens des amis pour payer à leur place). Jamais d'e-mail.
const { getSupabase } = require('./lib/supabase');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const G = require('./lib/groupes');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
    if (tropDEnvois(event, 'groupe-etat', 60)) return REPONSE_429;
    const q = event.queryStringParameters || {};
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    try {
        const g = await G.lire(supabase, q.g);
        const vue = g && G.vuePublique(g, q.t, await G.statuts(supabase, g));
        if (!vue) return json(404, { error: 'This group link doesn’t work. Ask your friend to send it again.' });
        const autres = await G.equipe(supabase, g, q.t).catch(e => { console.error('groupe-etat: crew not loaded', e && e.message); return []; });
        return json(200, autres.length ? { ...vue, equipe: autres } : vue);
    } catch (e) {
        console.error('groupe-etat:', e && e.message);
        return json(500, { error: 'We couldn’t load your group. Please try again.' });
    }
};
