// Lecture des réglages du site (app_settings « site:… ») par les fonctions : cache 60 s par clé ;
// base en panne : pas de nouvel essai avant 10 s, la dernière valeur connue reste. Ne lève jamais.
const CACHE_MS = 60 * 1000;
const ECHEC_MS = 10 * 1000;
const DELAI_MS = 2500;

const etats = new Map();

/** → { ok, valeur, neuve } : valeur JSON (null si absente), `neuve` vrai quand elle vient d'être lue en base. */
async function lireReglage(cle, { env = process.env, f = fetch, maintenant = Date.now() } = {}) {
    const e = etats.get(cle) || { chargeA: -Infinity, echecA: -Infinity, valeur: null };
    etats.set(cle, e);
    if (maintenant - e.chargeA < CACHE_MS) return { ok: true, valeur: e.valeur, neuve: false };
    if (maintenant - e.echecA < ECHEC_MS) return { ok: false, valeur: e.valeur, neuve: false };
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

function oublierReglages(cle) { if (cle) etats.delete(cle); else etats.clear(); }

module.exports = { lireReglage, oublierReglages };
