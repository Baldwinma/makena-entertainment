// Lecture des réglages du site (app_settings « site:… ») par les fonctions : cache 60 s par clé ;
// base en panne : pas de nouvel essai avant 10 s, la dernière valeur connue reste. Ne lève jamais.
const CACHE_MS = 60 * 1000;
const ECHEC_MS = 10 * 1000;
const DELAI_MS = 2500;

const etats = new Map();
/* préfixes lus en une requête (prechargerPrefixe) : une clé absente du résultat n'a pas de ligne en base */
const prefixes = new Map();

/** → { ok, valeur, neuve } : valeur JSON (null si absente), `neuve` vrai quand elle vient d'être lue en base. */
async function lireReglage(cle, { env = process.env, f = fetch, maintenant = Date.now() } = {}) {
    const e = etats.get(cle) || { chargeA: -Infinity, echecA: -Infinity, valeur: null };
    etats.set(cle, e);
    if (maintenant - e.chargeA < CACHE_MS) return { ok: true, valeur: e.valeur, neuve: false };
    if (maintenant - e.echecA < ECHEC_MS) return { ok: false, valeur: e.valeur, neuve: false };
    for (const [pre, p] of prefixes) {
        if (cle.startsWith(pre) && maintenant - p.chargeA < CACHE_MS && !p.illisibles.has(cle)) return { ok: true, valeur: null, neuve: false };
    }
    const url = env.SUPABASE_URL, k = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !k) return { ok: false, valeur: e.valeur, neuve: false };
    try {
        const r = await f(`${url}/rest/v1/app_settings?select=value&key=eq.${encodeURIComponent(cle)}`, {
            headers: { apikey: k, Authorization: `Bearer ${k}` }, signal: AbortSignal.timeout(DELAI_MS)
        });
        if (!r.ok) throw new Error('app_settings ' + r.status);
        const lignes = await r.json();
        e.valeur = lignes[0] ? JSON.parse(lignes[0].value) : null;
        e.chargeA = maintenant;
        return { ok: true, valeur: e.valeur, neuve: true };
    } catch (error) {
        console.error(`${cle} non chargé :`, error.message);
        e.echecA = maintenant;
        return { ok: false, valeur: e.valeur, neuve: false };
    }
}

/** Toutes les lignes dont la clé commence par `prefixe`, en une requête, mises dans le même cache que lireReglage :
 *  les écrans qui lisent beaucoup de pages (noms des soirées) ne font plus une requête par page. Faux si la base ne répond pas
 *  (chaque clé est alors lue une à une, comme avant). */
async function prechargerPrefixe(prefixe, { env = process.env, f = fetch, maintenant = Date.now() } = {}) {
    const p = prefixes.get(prefixe) || { chargeA: -Infinity, echecA: -Infinity, illisibles: new Set() };
    prefixes.set(prefixe, p);
    if (maintenant - p.chargeA < CACHE_MS) return true;
    if (maintenant - p.echecA < ECHEC_MS) return false;
    const url = env.SUPABASE_URL, k = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !k) return false;
    try {
        const r = await f(`${url}/rest/v1/app_settings?select=key,value&key=like.${encodeURIComponent(prefixe)}*`, {
            headers: { apikey: k, Authorization: `Bearer ${k}` }, signal: AbortSignal.timeout(DELAI_MS)
        });
        if (!r.ok) throw new Error('app_settings ' + r.status);
        const illisibles = new Set();
        for (const l of await r.json()) {
            try { etats.set(l.key, { chargeA: maintenant, echecA: -Infinity, valeur: JSON.parse(l.value) }); }
            catch (err) { illisibles.add(l.key); console.error(`${l.key} illisible :`, err.message); }
        }
        Object.assign(p, { chargeA: maintenant, illisibles });
        return true;
    } catch (error) {
        console.error(`${prefixe}* non chargé :`, error.message);
        p.echecA = maintenant;
        return false;
    }
}

function oublierReglages(cle) { if (cle) etats.delete(cle); else { etats.clear(); prefixes.clear(); } }

module.exports = { lireReglage, prechargerPrefixe, oublierReglages };
