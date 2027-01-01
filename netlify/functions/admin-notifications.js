// La cloche de l'Admin (propriétaire). GET ?langue=fr → { liste, nonLus } ; GET ?n=1 → { nonLus } ;
// POST { action: lire | nonlu | effacer | remettre | supprimer, ids, langue } → { liste, nonLus }.
const { requireAdmin, aLeDroit } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { jetonToujoursValable } = require('./lib/comptes');
const journal = require('./lib/push-journal');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const idsPropres = l => (Array.isArray(l) && l.length && l.length <= journal.MAX && l.every(x => journal.ID.test(String(x))) ? l : null);

exports.handler = async function (event) {
    const admin = requireAdmin(event);
    if (!admin) return json(401, { error: 'Unauthorized' });
    try {
        if (!(await jetonToujoursValable(admin))) return json(401, { error: 'Unauthorized' });
        if (!(await aLeDroit(admin, 'reglages'))) return json(403, { erreur: 'droits' });
        const supabase = getSupabase();
        if (!supabase) return json(503, { erreur: 'base' });
        if (event.httpMethod === 'GET') {
            const q = event.queryStringParameters || {};
            return json(200, q.n ? { nonLus: await journal.compter(supabase, admin.username) } : await journal.lister(supabase, admin.username, q.langue));
        }
        if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
        let b; try { b = JSON.parse(event.body || '{}'); } catch { b = null; }
        const ids = idsPropres(b && b.ids);
        if (!ids || !journal.ACTIONS.includes(b.action)) return json(400, { erreur: 'action' });
        return json(200, await journal.agir(supabase, admin.username, b.action, ids, b.langue));
    } catch (e) {
        console.error('admin-notifications:', e && e.message);
        return json(503, { erreur: 'base' });
    }
};
