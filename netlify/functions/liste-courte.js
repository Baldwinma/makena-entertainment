// Listes courtes : « notif:<page> » (inscription avec l'e-mail seul), « attente:<billet> » (liste d'attente d'une soirée complète)
// et « membres:site » (page Sign up : prénom, nom, e-mail, téléphone).
// Une ligne app_settings par inscrit, clé « site:liste:<liste>:<empreinte de l'e-mail> » : pas de table, renvoi sans doublon,
// et le préfixe « site: » la tient hors de l'écran Réglages. L'admin les lit avec admin-listes.
const crypto = require('crypto');
const { getSupabase } = require('./lib/supabase');
const { champTropLong } = require('./lib/champs');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { getTicketDefinition } = require('./lib/ticket-catalog');
const { chargerBilletsSite } = require('./lib/site-tickets');
const push = require('./lib/push');
const dire = require('./lib/push-messages');

const REINSCRIPTION_MS = 30 * 864e5;
const PREFIXE = 'site:liste:';
const LISTE = /^(notif|attente|membres):([a-z0-9_-]{1,60})$/;
const VILLE = /^[a-z0-9_-]{1,60}$/;
const VILLES_MAX = 6;
const TEL = /^\+[0-9]{7,19}$/;
const { nomSuspect } = require('./lib/noms');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const empreinte = email => crypto.createHash('sha256').update(email).digest('hex').slice(0, 16);

/** Prénom, WhatsApp et choix, tous facultatifs : { champs remplis } ou null si l'un est mal formé. */
function extrasNotif({ prenom, tel, choix }) {
    const r = {};
    const p = String(prenom || '').trim(), n = String(tel || '').replace(/[\s().-]/g, '').replace(/^00/, '+');
    if (p.length > 80 || nomSuspect(p) || (n && !TEL.test(n))) return null;
    if (p) r.prenom = p;
    if (n) r.tel = n;
    if (choix !== undefined) {
        if (!Array.isArray(choix) || choix.length > 6 || choix.some(c => typeof c !== 'string' || c.length > 40)) return null;
        r.choix = [...new Set(choix.map(c => c.trim()).filter(Boolean))];
    }
    return r;
}

/** Ligne déjà enregistrée. Base en panne : erreur (jamais écraser un prénom ou un numéro qu'on n'a pas pu lire). */
async function dejaInscrit(supabase, key) {
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', key).maybeSingle();
    if (error) throw new Error(error.message);
    try { const v = data ? JSON.parse(data.value) : null; return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

/** Villes choisies dans le billet de l'accueil : chacune est une liste « notif:<ville> ». null si mal formées. */
function villesNotif(villes) {
    if (villes === undefined) return [];
    if (!Array.isArray(villes) || villes.length > VILLES_MAX || villes.some(v => typeof v !== 'string' || !VILLE.test(v))) return null;
    return [...new Set(villes)];
}

/** Ligne d'un inscrit, complétée avec ce qui est déjà gardé. */
async function ligneNotif(supabase, liste, email, extra) {
    const key = `${PREFIXE}${liste}:${empreinte(email)}`;
    const { alerte, rappel, t, ...reste } = await dejaInscrit(supabase, key);
    /* déjà prévenu d'une ouverture passée et de nouveau inscrit : il attend la prochaine */
    const attend = alerte && Date.now() - Date.parse(alerte) > REINSCRIPTION_MS;
    return { key, value: JSON.stringify({ ...reste, ...(alerte && !attend ? { alerte, ...(rappel ? { rappel } : {}) } : {}), email, liste, ...extra, voulu: new Date().toISOString(), /* dernière demande : compte plus qu'une désinscription antérieure, pour cette alerte seulement */ t: (!attend && t) || new Date().toISOString() }) };
}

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
    if (m[1] === 'attente') await chargerBilletsSite(); /* soirée ajoutée dans l'Admin */
    if (m[1] === 'attente' && !getTicketDefinition(m[2])) return json(400, { error: 'Unknown list.' });
    if (m[1] === 'membres' && m[2] !== 'site') return json(400, { error: 'Unknown list.' });
    const extra = {};
    if (m[1] === 'membres') {
        if (nomSuspect(payload.firstName) || nomSuspect(payload.lastName)) return json(400, { error: 'Use your name only, without links or symbols.' });
        const prenom = String(payload.firstName || '').trim(), nom = String(payload.lastName || '').trim(), tel = String(payload.phone || '').trim();
        if (!prenom || !nom || champTropLong({ prenom, nom }, { prenom: 80, nom: 80 })) return json(400, { error: 'Enter your first and last name.' });
        if (!TEL.test(tel)) return json(400, { error: 'Enter a valid phone number.' });
        Object.assign(extra, { prenom, nom, tel });
    }

    let villes = [];
    if (m[1] === 'notif') {
        const plus = extrasNotif(payload);
        villes = villesNotif(payload.villes);
        if (!plus || !villes) return json(400, { error: 'Invalid details.' });
        Object.assign(extra, plus);
    }

    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    /* le billet Get notified envoie l'e-mail d'abord, puis le prénom, le WhatsApp et les choix : on complète la ligne */
    let lignes = [{ key: `${PREFIXE}${liste}:${empreinte(email)}`, value: JSON.stringify({ email, liste, ...extra, t: new Date().toISOString() }) }];
    if (m[1] === 'notif') {
        const { choix: _choix, ...personne } = extra; /* les choix d'une ville (musique…) ne sont pas les villes choisies */
        const autres = villes.map(v => `notif:${v}`).filter(l => l !== liste);
        try {
            lignes = await Promise.all([ligneNotif(supabase, liste, email, extra), ...autres.map(l => ligneNotif(supabase, l, email, personne))]);
        } catch (e) {
            console.error('liste-courte : lecture impossible', e.message);
            return json(500, { error: 'We could not save your email. Please try again.' });
        }
    }
    const { error } = await supabase.from('app_settings').upsert(lignes.length > 1 ? lignes : lignes[0], { onConflict: 'key' });
    if (error) {
        console.error('liste-courte : enregistrement impossible', error.message);
        return json(500, { error: 'We could not save your email. Please try again.' });
    }
    const quoi = m[1] === 'attente' ? getTicketDefinition(m[2]).name : [...new Set([m[2], ...villes])];
    await push.prevenir('inscrit', dire.inscrit(m[1], quoi), { id: `${liste}:${empreinte(email)}`, supabase, max: push.MAX_COURT_MS });
    return json(200, { ok: true });
};

exports.PREFIXE = PREFIXE;
