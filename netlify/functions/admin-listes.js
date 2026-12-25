// Admin Ventes → Listes : inscrits des listes courtes (liste-courte.js, dont la page Sign up), regroupés par liste, plus récents d'abord.
const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { toutesLignes } = require('./lib/lignes');
const { getTicketDefinition } = require('./lib/ticket-catalog');
const { chargerBilletsSite } = require('./lib/site-tickets');

const PREFIXE = 'site:liste:';
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

function regrouper(lignes) {
    const parListe = new Map();
    for (const l of lignes) {
        let v;
        try { v = JSON.parse(l.value); } catch { continue; }
        if (!v || typeof v.email !== 'string' || typeof v.liste !== 'string') continue;
        if (!parListe.has(v.liste)) parListe.set(v.liste, []);
        const i = { email: v.email, t: String(v.t || '') };
        for (const k of ['prenom', 'nom', 'tel', 'alerte']) if (typeof v[k] === 'string') i[k] = v[k];
        if (Array.isArray(v.choix) && v.choix.length) i.choix = v.choix.filter(c => typeof c === 'string');
        parListe.get(v.liste).push(i);
    }
    return [...parListe].map(([liste, inscrits]) => {
        const [type, id] = liste.split(':');
        const nom = type === 'attente' ? (getTicketDefinition(id)?.name || id) : type === 'membres' ? 'Sign up' : id === 'site' ? 'Home page' : id;
        return { liste, type, id, nom, inscrits: inscrits.sort((a, b) => b.t.localeCompare(a.t)) };
    }).sort((a, b) => (b.inscrits[0]?.t || '').localeCompare(a.inscrits[0]?.t || ''));
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
    if (!(await requireRole(event, 'gestion'))) return json(401, { error: 'Unauthorized' });
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    try {
        await chargerBilletsSite();
        const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', `${PREFIXE}%`).order('key', { ascending: true }));
        return json(200, { listes: regrouper(lignes) });
    } catch (e) {
        console.error('admin-listes : lecture impossible', e.message);
        return json(500, { error: 'Could not load the lists.' });
    }
};

exports.regrouper = regrouper;
