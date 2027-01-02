// Désinscription des e-mails marketing : jeton HMAC par adresse, clé hachée (jamais d'adresse en clair en base).
// Seuls les envois marketing sont filtrés ; les e-mails transactionnels ne le sont pas.
const crypto = require('crypto');
const { lireReglage, oublierReglages } = require('./reglages-site');

const SECRET_MIN = 24;
const BASE = 'https://makenaevents.com';
const PREFIXE = 'site:desinscrit:';
const SOURCES = new Set(['lien', 'paiement', 'admin']);
const DELAI_MS = 2500;
const PAGE = 1000;

const normaliser = v => String(v || '').trim().toLowerCase();

/** HMAC-SHA256 de l'adresse normalisée, base64url. */
function jeton(email, secret) {
    return crypto.createHmac('sha256', String(secret)).update(normaliser(email)).digest('base64url');
}

/** Comparaison en temps constant ; faux si le jeton est absent ou de longueur différente. */
function jetonValide(email, j, secret) {
    if (typeof j !== 'string' || !j || !secret) return false;
    const attendu = Buffer.from(jeton(email, secret));
    const recu = Buffer.from(j);
    return attendu.length === recu.length && crypto.timingSafeEqual(attendu, recu);
}

/** 'site:desinscrit:' + 32 premiers caractères hex du SHA-256 de l'adresse normalisée. */
function cle(email) {
    return PREFIXE + crypto.createHash('sha256').update(normaliser(email)).digest('hex').slice(0, 32);
}

const secretOk = env => typeof env?.UNSUBSCRIBE_SECRET === 'string' && env.UNSUBSCRIBE_SECRET.length >= SECRET_MIN;
const base = env => (typeof env.SITE_URL === 'string' && env.SITE_URL.startsWith('https://') ? env.SITE_URL.replace(/\/+$/, '') : BASE);

/** Lien de désinscription ; null si UNSUBSCRIBE_SECRET fait moins de 24 caractères. */
function lien(email, env = process.env) {
    if (!secretOk(env)) return null;
    const e = normaliser(email);
    return `${base(env)}/.netlify/functions/desinscription?e=${encodeURIComponent(e)}&j=${jeton(e, env.UNSUBSCRIBE_SECRET)}`;
}

/** En-têtes RFC 8058 (désinscription en un clic) ; null sans lien. */
function entetes(email, env = process.env) {
    const l = lien(email, env);
    return l ? { 'List-Unsubscribe': `<${l}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : null;
}

/** Lien à mettre au bout du pied d'un e-mail ; vide si UNSUBSCRIBE_SECRET manque. */
function lienPied(email, env = process.env) {
    const l = lien(email, env);
    return l ? ` <a href="${l.replace(/&/g, '&amp;')}" style="color:inherit">Unsubscribe</a>` : '';
}

const connexion = env => ({ url: env.SUPABASE_URL, k: env.SUPABASE_SERVICE_ROLE_KEY });

/** Production : valeur JSON de app_settings[cle] (null si absente). Lève si la base est injoignable : jamais de repli silencieux. */
async function lireProd(c, { env = process.env, f = fetch } = {}) {
    oublierReglages(c); // lecture fraîche : une désinscription récente doit s'appliquer tout de suite
    const r = await lireReglage(c, { env, f });
    if (!r.ok) throw new Error('desinscription : lecture impossible');
    return r.valeur;
}

/** Production : upsert app_settings (key, value en texte JSON). */
async function ecrireProd(c, valeur, { env = process.env, f = fetch } = {}) {
    const { url, k } = connexion(env);
    if (!url || !k) throw new Error('desinscription : base non configurée');
    const r = await f(`${url}/rest/v1/app_settings?on_conflict=key`, {
        method: 'POST',
        headers: { apikey: k, Authorization: `Bearer ${k}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ key: c, value: JSON.stringify(valeur) }),
        signal: AbortSignal.timeout(DELAI_MS)
    });
    if (!r.ok) throw new Error('desinscription : écriture ' + r.status);
    oublierReglages(c);
}

/** Production : liste des clés app_settings commençant par `prefixe` → string[]. Pagine (PostgREST plafonne à max-rows sans erreur) ; lève au moindre échec. */
async function lireToutProd(prefixe, { env = process.env, f = fetch } = {}) {
    const { url, k } = connexion(env);
    if (!url || !k) throw new Error('desinscription : base non configurée');
    const cles = [];
    for (let debut = 0; ; debut += PAGE) {
        const r = await f(`${url}/rest/v1/app_settings?select=key&key=like.${encodeURIComponent(prefixe)}*&order=key&limit=${PAGE}&offset=${debut}`, {
            headers: { apikey: k, Authorization: `Bearer ${k}` }, signal: AbortSignal.timeout(DELAI_MS * 4)
        });
        if (!r.ok) throw new Error('desinscription : liste ' + r.status);
        const lignes = await r.json();
        cles.push(...lignes.map(l => l.key));
        if (lignes.length < PAGE) return cles;
    }
}

/** `lire(cle)` → valeur ou null. */
async function estDesinscrit(email, { lire = lireProd } = {}) {
    return (await lire(cle(email))) != null;
}

/** `ecrire(cle, valeur)` ; valeur {t: ISO, source}, sans adresse. */
async function desinscrire(email, { ecrire = ecrireProd } = {}, source = 'lien') {
    if (!SOURCES.has(source)) throw new Error('desinscription : source inconnue');
    await ecrire(cle(email), { t: new Date().toISOString(), source });
}

/** `lireTout(prefixe)` → tableau de clés (chaînes) ou de lignes {key} ; renvoie un Set de clés. */
async function ensembleDesinscrits({ lireTout = lireToutProd } = {}) {
    const lignes = await lireTout(PREFIXE);
    return new Set(lignes.map(l => (typeof l === 'string' ? l : l.key)));
}

/** Inscrits à « Get notified » à prévenir de l'ouverture : pas désinscrits, ou inscrits de nouveau après leur désinscription (voulu).
 *  Seulement pour l'alerte demandée et son rappel : les campagnes restent coupées. Marque illisible : pas d'envoi. */
async function joignables(lignes, desinscrits, { lire = lireProd } = {}) {
    const garde = await Promise.all(lignes.map(async ({ v }) => {
        if (!desinscrits.has(cle(v.email))) return true;
        if (!v.voulu) return false;
        try { const marque = await lire(cle(v.email)); return !!(marque && marque.t && marque.t < v.voulu); } catch { return false; }
    }));
    return lignes.filter((_, i) => garde[i]);
}

const CLE_CONSENTEMENT = 'site:consentement:depuis';

/** Métadonnée Stripe de la case « pas d'actus » : mk_news '0' seulement si sansActus === true (booléen strict), absente sinon. */
function versMetaNews(payload) {
    return payload && payload.sansActus === true ? { mk_news: '0' } : {};
}

/** Après un paiement confirmé : désinscrit l'acheteur si la case était cochée, et date le début du consentement (une fois).
 *  Ne lève jamais : une panne ici ne doit bloquer ni les billets, ni les e-mails, ni la commande. Aucune adresse dans les journaux. */
async function apresPaiement(session, { ecrire = ecrireProd, lire = lireProd } = {}) {
    const email = session && session.customer_details && session.customer_details.email;
    if (session && session.metadata && session.metadata.mk_news === '0' && email) {
        try { await desinscrire(email, { ecrire }, 'paiement'); }
        catch (e) { console.error('désinscription au paiement : échec pour', session.id, e && e.message); }
    }
    try {
        if ((await lire(CLE_CONSENTEMENT)) == null) await ecrire(CLE_CONSENTEMENT, new Date().toISOString().slice(0, 10));
    } catch (e) { console.error('consentement : date non écrite pour', session && session.id, e && e.message); }
}

module.exports = { normaliser, versMetaNews, apresPaiement, CLE_CONSENTEMENT, jeton, jetonValide, cle, lien, entetes, lienPied, estDesinscrit, desinscrire, ensembleDesinscrits, joignables, PREFIXE, lireProd, ecrireProd, lireToutProd, PAGE };
