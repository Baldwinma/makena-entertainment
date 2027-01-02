// Comptes de l'admin : comptes nommés stockés dans app_settings (clé « site:comptes », mots de passe hachés scrypt)
// en plus des comptes des variables d'environnement (ADMIN_USERNAME/ADMIN_PASSWORD, ADMIN_USERS), qui restent propriétaires.
// Trois rôles : propriétaire (tout), éditeur (pages et images), accueil (scan des billets).
const crypto = require('crypto');

const CLE = 'site:comptes';
const ROLES = ['proprietaire', 'editeur', 'accueil'];
// « agent » : les agents IA de Makena Business (fonction agent-ecriture) ; jamais un compte de connexion (absent de ROLES).
const PERMISSIONS = { proprietaire: ['*'], editeur: ['pages', 'images'], accueil: ['scan'], agent: ['pages'] };
const FORMAT_NOM = /^[a-z0-9][a-z0-9._-]{2,39}$/i;
const MDP_MIN = 12;
const MDP_MAX = 200;
const CACHE_MS = 30 * 1000;
const DELAI_MS = 5000;

const propre = v => String(v || '').trim();
const memeNom = (a, b) => propre(a).toLowerCase() === propre(b).toLowerCase();

function autorise(role, permission) {
    const p = PERMISSIONS[role];
    return !!p && (p.includes('*') || p.includes(permission));
}

function hacher(mdp) {
    const sel = crypto.randomBytes(16);
    const h = crypto.scryptSync(String(mdp), sel, 64, { N: 16384, r: 8, p: 1 });
    return `scrypt$${sel.toString('base64url')}$${h.toString('base64url')}`;
}

function verifierMdp(mdp, empreinte) {
    const [algo, sel, h] = String(empreinte || '').split('$');
    if (algo !== 'scrypt' || !sel || !h) return false;
    const attendu = Buffer.from(h, 'base64url');
    const calcule = crypto.scryptSync(String(mdp), Buffer.from(sel, 'base64url'), attendu.length, { N: 16384, r: 8, p: 1 });
    return calcule.length === attendu.length && crypto.timingSafeEqual(calcule, attendu);
}

/** Comptes des variables d'environnement (propriétaires). */
function comptesEnv(env = process.env) {
    const l = String(env.ADMIN_USERS || '').split(',').map(x => x.trim()).filter(Boolean).map(x => {
        const i = x.indexOf(':');
        return i === -1 ? null : { nom: x.slice(0, i).trim(), mdp: x.slice(i + 1).trim() };
    }).filter(x => x && x.nom && x.mdp);
    if (env.ADMIN_USERNAME && env.ADMIN_PASSWORD) l.push({ nom: propre(env.ADMIN_USERNAME), mdp: propre(env.ADMIN_PASSWORD) });
    return l;
}

/** Lecture d'un réglage app_settings par l'API REST de Supabase (valeur texte, ou null). */
async function lireSupabase(cle, env = process.env, f = fetch) {
    const url = env.SUPABASE_URL, k = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !k) return null;
    const r = await f(`${url}/rest/v1/app_settings?select=value&key=eq.${encodeURIComponent(cle)}`, {
        headers: { apikey: k, Authorization: `Bearer ${k}` }, signal: AbortSignal.timeout(DELAI_MS)
    });
    if (!r.ok) throw new Error('lecture comptes ' + r.status);
    const l = await r.json();
    return l[0] ? l[0].value : null;
}

/** Liste des comptes stockés (sans erreur : une valeur illisible donne une liste vide). */
function analyser(valeur) {
    try {
        const l = JSON.parse(valeur || '[]');
        return Array.isArray(l) ? l.filter(c => c && FORMAT_NOM.test(c.nom) && ROLES.includes(c.role) && c.hash) : [];
    } catch {
        return [];
    }
}

async function lireComptes(lire = k => lireSupabase(k)) {
    return analyser(await lire(CLE));
}

/** Identifiants → { username, role, src } ou null. Les comptes de l'environnement passent d'abord.
 *  Lève une erreur si les comptes ne se lisent pas : une panne n'est pas un mauvais mot de passe. */
async function authentifier(nom, mdp, { env = process.env, lire } = {}) {
    nom = propre(nom); mdp = propre(mdp);
    if (!nom || !mdp || mdp.length > MDP_MAX) return null;
    const e = comptesEnv(env).find(c => memeNom(c.nom, nom) && egal(c.mdp, mdp));
    if (e) return { username: e.nom, role: 'proprietaire', src: 'env' };
    let stockes;
    try { stockes = await lireComptes(lire); } catch (err) { throw new Error('comptes illisibles : ' + err.message); }
    const c = stockes.find(x => memeNom(x.nom, nom));
    // Même coût (scrypt) que le compte existe ou non : le temps de réponse ne révèle pas les noms.
    const bon = verifierMdp(mdp, c && c.hash ? c.hash : HASH_LEURRE_());
    if (!c || c.actif === false || !bon) return null;
    return { username: c.nom, role: c.role, src: 'compte' };
}

/** Comparaison à temps constant (empreintes de même longueur). */
function egal(a, b) {
    const h = x => crypto.createHash('sha256').update(String(x)).digest();
    return crypto.timingSafeEqual(h(a), h(b));
}
let leurre;
const HASH_LEURRE_ = () => leurre || (leurre = hacher('leurre-sans-compte-' + crypto.randomBytes(8).toString('hex')));

let cache = { t: 0, v: null };
function viderCache() { cache = { t: 0, v: null }; }

/** Un jeton de compte stocké reste valable tant que le compte existe, est actif, garde son rôle et son mot de passe. */
async function jetonToujoursValable(p, lire = k => lireSupabase(k)) {
    if (p.src !== 'compte') return true;
    /* refus d'après une liste gardée en mémoire : relue avant de conclure (compte tout juste créé, rouvert ou modifié) */
    if (Date.now() - cache.t < CACHE_MS && cache.v && compteValable(cache.v, p)) return true;
    let l;
    try { l = await lireComptes(lire); cache = { t: Date.now(), v: l }; } catch (err) {
        // Panne passagère : la dernière liste connue sert encore ; sans elle, l'erreur remonte (503), jamais une déconnexion.
        console.error('comptes :', err.message);
        if (!cache.v) throw err;
        l = cache.v;
    }
    return compteValable(l, p);
}

/** Compte présent, actif, même rôle, et inchangé depuis la connexion (l'heure de connexion survit aux prolongations). */
function compteValable(l, p) {
    const c = l.find(x => memeNom(x.nom, p.username));
    if (!c || c.actif === false || c.role !== p.role) return false;
    return !c.depuis || Math.floor(Date.parse(c.depuis) / 1000) <= (p.conn || p.iat || 0);
}

/** Ligne de la double vérification d'un compte (lib/deux-facteurs.js). Ici pour rester lisible sans ouvrir la base. */
const cle2fa = nom => 'site:2fa:' + String(nom || '').trim().toLowerCase();

module.exports = { cle2fa, CLE, ROLES, PERMISSIONS, FORMAT_NOM, MDP_MIN, MDP_MAX, autorise, hacher, verifierMdp, comptesEnv, lireSupabase, analyser, lireComptes, authentifier, jetonToujoursValable, viderCache, memeNom };
