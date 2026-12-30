// Admin Ventes → Listes : inscrits des listes courtes (liste-courte.js, dont la page Sign up), regroupés par liste, plus récents d'abord,
// avec leurs achats et le suivi de l'équipe (note, dernier contact).
const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { chargerBilletsSite } = require('./lib/site-tickets');
const { regrouper, achatsDe, lireListes } = require('./lib/inscrits');
const { lireSuivis } = require('./lib/suivi');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
    if (!(await requireRole(event, 'gestion'))) return json(401, { error: 'Unauthorized' });
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    try {
        await chargerBilletsSite();
        const listes = await lireListes(supabase);
        const emails = new Set(listes.flatMap(l => l.inscrits.map(i => i.email.trim().toLowerCase())));
        if (!emails.size) return json(200, { listes, achats: {}, suivi: {} });
        /* suivi illisible : null, l'écran le dit au lieu de montrer des fiches vides */
        const [achats, suivis] = await Promise.all([achatsDe(supabase, emails), lireSuivis(supabase).catch(e => { console.error('admin-listes : suivi non lu', e.message); return null; })]);
        const suivi = suivis && Object.fromEntries([...suivis].filter(([e]) => emails.has(e)).map(([e, { note, contacte, par }]) => [e, { note, contacte, par }]));
        return json(200, { listes, achats, suivi });
    } catch (e) {
        console.error('admin-listes : lecture impossible', e.message);
        return json(500, { error: 'Could not load the lists.' });
    }
};

exports.regrouper = regrouper;
