// Pannes connues du site : une ligne app_settings par sorte (« site:incident:<sorte> »), jamais de nom ni d'e-mail de client.
// Écrites par les fonctions de paiement (suivre) et par la surveillance ; lues par l'e-mail d'alerte et par Admin › Réglages › Règles.

const PREFIXE = 'site:incident:';
const PASSAGE = PREFIXE + 'passage'; /* date du dernier contrôle */
const DETAIL_MAX = 300, DETAILS_MAX = 10;
const NOTE_MAX_MS = 2500; /* noter une panne ne retarde jamais longtemps la réponse au client */

const objet = v => { try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : null; } catch { return null; } };
const propre = d => [].concat(d || []).filter(Boolean).slice(0, DETAILS_MAX).map(x => String(x).slice(0, DETAIL_MAX));

/** Lignes app_settings → { verifie, problemes: [{ type, depuis, dernier, n, detail, envoye? }] }, le plus ancien d'abord. */
function depuisLignes(lignes) {
    const verifie = (lignes || []).find(l => l.key === PASSAGE)?.value || null;
    const problemes = (lignes || []).filter(l => l.key !== PASSAGE).map(l => ({ type: l.key.slice(PREFIXE.length), ...objet(l.value) }))
        .filter(p => p.depuis).sort((a, b) => a.depuis.localeCompare(b.depuis));
    return { verifie, problemes };
}
async function etat(supabase) {
    const { data, error } = await supabase.from('app_settings').select('key, value').like('key', PREFIXE + '%');
    if (error) throw new Error('app_settings: ' + error.message);
    return depuisLignes(data);
}
async function ecrire(supabase, key, value) {
    const { error } = await supabase.from('app_settings').upsert({ key, value }, { onConflict: 'key' });
    if (error) throw new Error('app_settings: ' + error.message);
}
/** Ouvre la panne, ou la compte une fois de plus. */
async function noter(supabase, type, detail, maintenant = new Date()) {
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', PREFIXE + type).maybeSingle();
    if (error) throw new Error('app_settings: ' + error.message);
    const avant = objet(data?.value) || {}, le = maintenant.toISOString();
    await ecrire(supabase, PREFIXE + type, JSON.stringify({ ...avant, depuis: avant.depuis || le, dernier: le, n: (avant.n || 0) + 1, detail: propre(detail) }));
}
const dite = (supabase, { type, ...p }, maintenant) => ecrire(supabase, PREFIXE + type, JSON.stringify({ ...p, envoye: maintenant.toISOString(), dits: p.detail }));
const passage = (supabase, maintenant) => ecrire(supabase, PASSAGE, maintenant.toISOString());
async function clore(supabase, type) {
    const { error } = await supabase.from('app_settings').delete().eq('key', PREFIXE + type);
    if (error) throw new Error('app_settings: ' + error.message);
}

/** Note la panne sans jamais lever ni dépasser NOTE_MAX_MS. */
async function noterDoucement(type, detail) {
    let minuterie;
    try {
        const supabase = require('./supabase').getSupabase(); /* chargé au besoin : l'Admin ne lit que les lignes */
        if (!supabase) return;
        await Promise.race([noter(supabase, type, detail), new Promise((_, ko) => { minuterie = setTimeout(() => ko(new Error('too slow')), NOTE_MAX_MS); })]);
    } catch (e) { console.error('incidents: not recorded', type, e && e.message); } finally { clearTimeout(minuterie); }
}
/** Habille une fonction Netlify : une réponse 5xx ou une exception est notée ; la réponse ne change pas. */
const suivre = (type, repondre) => async (...a) => {
    let r;
    try { r = await repondre(...a); } catch (e) { await noterDoucement(type, 'Exception'); throw e; }
    if (r && r.statusCode >= 500) await noterDoucement(type, objet(r.body)?.error || 'HTTP ' + r.statusCode);
    return r;
};

module.exports = { PREFIXE, PASSAGE, depuisLignes, etat, noter, dite, passage, clore, noterDoucement, suivre };
