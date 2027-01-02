// Suivi des inscrits par l'équipe : une ligne app_settings « site:suivi:<empreinte de l'adresse> » par personne,
// { email, note, contacte, par, envois }. envois : empreintes des annonces déjà reçues, pour ne jamais envoyer deux fois la même.
const crypto = require('crypto');
const { toutesLignes } = require('./lignes');
const { parPaquets } = require('./commande-multiple');

const PREFIXE = 'site:suivi:';
const NOTE_MAX = 500, ENVOIS_MAX = 30, LOT = 500;
const normaliser = v => String(v || '').trim().toLowerCase();
const cleSuivi = email => PREFIXE + crypto.createHash('sha256').update(normaliser(email)).digest('hex').slice(0, 32);
const VIDE = { note: '', contacte: '', par: '', envois: [] };

function lireLigne(value) {
    try {
        const v = JSON.parse(value);
        return v && typeof v.email === 'string' ? { ...VIDE, ...v, envois: Array.isArray(v.envois) ? v.envois : [] } : null;
    } catch { return null; }
}

/** Map adresse → suivi. Lève si la lecture échoue. */
async function lireSuivis(supabase) {
    const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', PREFIXE + '%').order('key'));
    return new Map(lignes.map(l => lireLigne(l.value)).filter(Boolean).map(v => [normaliser(v.email), v]));
}

/** Change la note ou le dernier contact d'une personne ; le reste est gardé. */
async function noterSuivi(supabase, email, plus) {
    const key = cleSuivi(email);
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', key).maybeSingle();
    if (error) throw new Error('app_settings: ' + error.message);
    const v = { ...VIDE, ...(data && lireLigne(data.value)), email: normaliser(email), ...plus };
    const r = await supabase.from('app_settings').upsert({ key, value: JSON.stringify(v) }, { onConflict: 'key' });
    if (r.error) throw new Error('app_settings: ' + r.error.message);
    return { note: v.note, contacte: v.contacte, par: v.par };
}

/** Annonce partie : contacté maintenant (`le` vide : adresse refusée, seulement ne plus réessayer), empreinte retenue. Rend faux si une écriture échoue (l'envoi, lui, est fait). */
async function noterEnvoi(supabase, suivis, emails, { empreinte, le, par }) {
    let ok = true;
    /* relu juste avant : une note écrite par l'équipe pendant l'envoi n'est pas effacée */
    const frais = new Map();
    try { for (const l of await parPaquets(emails.map(cleSuivi), k => supabase.from('app_settings').select('key, value').in('key', k).then(r => { if (r.error) throw new Error(r.error.message); return r.data || []; }))) { const v = lireLigne(l.value); if (v) frais.set(l.key, v); } }
    catch (e) { console.error('suivi : relecture impossible', e.message); }
    const lignes = emails.map(e => { const v = frais.get(cleSuivi(e)) || suivis.get(normaliser(e)) || VIDE; return { key: cleSuivi(e), value: JSON.stringify({ ...v, email: normaliser(e), ...(le ? { contacte: le, par } : {}), envois: [...v.envois.filter(x => x !== empreinte), empreinte].slice(-ENVOIS_MAX) }) }; });
    for (let i = 0; i < lignes.length; i += LOT) {
        const { error } = await supabase.from('app_settings').upsert(lignes.slice(i, i + LOT), { onConflict: 'key' });
        if (error) { ok = false; console.error('suivi : envoi non noté', error.message); }
    }
    return ok;
}

module.exports = { PREFIXE, NOTE_MAX, normaliser, cleSuivi, lireSuivis, noterSuivi, noterEnvoi };
