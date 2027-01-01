// Après une vente : la release vendue est-elle bientôt épuisée, ou épuisée ? Une seule notification par release et par nombre de places.
// Compté sur les billets vendus, jamais sur les paniers en cours (ils peuvent être abandonnés).
const push = require('./push');
const dire = require('./push-messages');

const BILLETS_MAX = 6;

async function etatStock(supabase, lignes, { dispo, noms, envoi, lireCompte }) {
    if (!(await push.abonnes(supabase, ['presque', 'epuise'])).length) return 0;
    const vendus = new Map();
    for (const l of lignes || []) { const m = l.price?.product?.metadata || {}; if (m.ticket_id) vendus.set(m.ticket_id + '|' + (m.tier_id || ''), [m.ticket_id, m.tier_id]); }
    if (!vendus.size) return 0;
    const [pourcent, carte] = await Promise.all([push.seuil(supabase), noms()]);
    let n = 0;
    for (const [billet, palier] of [...vendus.values()].slice(0, BILLETS_MAX)) {
        const d = await dispo(supabase, billet);
        const t = d && !d.fermee && d.tiers.find(x => x.id === palier);
        if (!t || !(t.capacity > 0)) continue;
        const reste = Math.max(0, t.capacity - t.sold), nom = carte.get(billet) || d.name;
        const type = reste === 0 ? 'epuise' : reste * 100 <= t.capacity * pourcent ? 'presque' : null;
        if (!type) continue;
        const m = type === 'epuise' ? dire.epuise(nom, t.name, d.tiers.find(x => x.active && x.id !== t.id)?.name) : dire.presque(nom, t.name, reste);
        n += await push.prevenir(type, m, { supabase, cle: `${push.PALIER}${type}:${billet}:${t.id}:${t.capacity}`, envoi, lireCompte });
    }
    return n;
}

/** Ne lève jamais et ne dépasse pas `max`. */
async function verifierStock(lignes, { supabase, max = 4000, dispo = (s, id) => require('./tier-availability').getAvailabilityForTicket(s, id), noms = () => require('./noms-soirees').nomsSoirees(), ...o } = {}) {
    let minuterie;
    try {
        const s = supabase || require('./supabase').getSupabase();
        if (!s) return 0;
        return await Promise.race([etatStock(s, lignes, { dispo, noms, ...o }), new Promise((_, ko) => { minuterie = setTimeout(() => ko(new Error('too slow')), max); })]);
    } catch (e) { console.error('push-stock:', e && e.message); return 0; } finally { clearTimeout(minuterie); }
}
module.exports = { verifierStock };
