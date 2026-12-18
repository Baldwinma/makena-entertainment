// Listes courtes : « notif:<page> » (inscription avec l'e-mail seul), « attente:<billet> » (liste d'attente d'une soirée complète)
// et « membres:site » (page Sign up : prénom, nom, e-mail, téléphone).
// Une ligne app_settings par inscrit, clé « site:liste:<liste>:<empreinte de l'e-mail> » : pas de table, renvoi sans doublon,
// et le préfixe « site: » la tient hors de l'écran Réglages. L'admin les lit avec admin-listes.
const crypto = require('crypto');
const { getSupabase } = require('./lib/supabase');
const { champTropLong } = require('./lib/champs');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { getTicketDefinition } = require('./lib/ticket-catalog');

const PREFIXE = 'site:liste:';
const LISTE = /^(notif|attente|membres):([a-z0-9_-]{1,60})$/;
const TEL = /^\+[0-9]{7,19}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const empreinte = email => crypto.createHash('sha256').update(email).digest('hex').slice(0, 16);

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    if (tropDEnvois(event, 'liste', 10)) return REPONSE_429;

    let payload;
    try { payload = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }
    const email = String(payload.email || '').trim().toLowerCase();
    const liste = String(payload.liste || '').trim();
    if (champTropLong({ email, liste }, { email: 254, liste: 70 })) return json(400, { error: 'Enter a valid email address.' });
    if (!EMAIL.test(email)) return json(400, { error: 'Enter a valid email address.' });
    const m = LISTE.exec(liste);
    if (!m) return json(400, { error: 'Unknown list.' });
    if (m[1] === 'attente' && !getTicketDefinition(m[2])) return json(400, { error: 'Unknown list.' });
    if (m[1] === 'membres' && m[2] !== 'site') return json(400, { error: 'Unknown list.' });
    const extra = {};
    if (m[1] === 'membres') {
        const prenom = String(payload.firstName || '').trim(), nom = String(payload.lastName || '').trim(), tel = String(payload.phone || '').trim();
        if (!prenom || !nom || champTropLong({ prenom, nom }, { prenom: 80, nom: 80 })) return json(400, { error: 'Enter your first and last name.' });
        if (!TEL.test(tel)) return json(400, { error: 'Enter a valid phone number.' });
        Object.assign(extra, { prenom, nom, tel });
    }

    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    const ligne = { key: `${PREFIXE}${liste}:${empreinte(email)}`, value: JSON.stringify({ email, liste, ...extra, t: new Date().toISOString() }) };
    const { error } = await supabase.from('app_settings').upsert(ligne, { onConflict: 'key' });
    if (error) {
        console.error('liste-courte : enregistrement impossible', error.message);
        return json(500, { error: 'We could not save your email. Please try again.' });
    }
    return json(200, { ok: true });
};

exports.PREFIXE = PREFIXE;
