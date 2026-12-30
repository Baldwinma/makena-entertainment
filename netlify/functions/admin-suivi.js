// Admin Ventes → Inscrits : note de l'équipe et dernier contact d'une personne. POST { email, note?, contacte?: vrai | faux }.
const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const { adresseValide } = require('./lib/envoi-lots');
const { noterSuivi, NOTE_MAX } = require('./lib/suivi');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    const admin = await requireRole(event, 'gestion');
    if (!admin) return json(401, { error: 'Unauthorized' });
    let p;
    try { p = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }
    const email = String(p?.email || '').trim();
    const plus = {
        ...(typeof p?.note === 'string' ? { note: p.note.trim().slice(0, NOTE_MAX) } : {}),
        ...(typeof p?.contacte === 'boolean' ? { contacte: p.contacte ? new Date().toISOString() : '', par: p.contacte ? String(admin.username || '') : '' } : {}),
    };
    if (!adresseValide(email) || !Object.keys(plus).length) return json(400, { error: 'Invalid request body.' });
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    try { return json(200, { suivi: await noterSuivi(supabase, email, plus) }); } catch (e) {
        console.error('admin-suivi : écriture impossible', e.message);
        return json(500, { error: 'Could not save.' });
    }
};
