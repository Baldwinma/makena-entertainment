// Codes promo créés dans l'admin (propriétaire) : document app_settings « site:codes_promo ».
// Portée : tous les billets, des destinations (pages festival) ou des billets choisis. La remise est calculée ici,
// sur les seules lignes concernées, puis passée à Stripe en coupon à usage unique (create-checkout-session).
// Chaque paiement réussi laisse une clé « site:promo-usage:<CODE>:<session> » (webhook) : compte des usages, sans table.
const { toutesLignes } = require('./lignes');

const CLE = 'site:codes_promo';
const PREFIXE_USAGE = 'site:promo-usage:';
const PREFIXE_ATTENTE = 'site:promo-attente:'; /* paiement ouvert avec un code limité, pas encore payé */
const FORMAT = /^[A-Z0-9-]{3,30}$/;
const REMISE_MAX = 100; /* 100 % : billets concernés gratuits (commande à 0 sans frais, webhook « no_payment_required ») */

const normaliser = code => String(code ?? '').trim().toUpperCase();

/** Liste des codes enregistrés ; [] si le document manque ou est illisible. */
function analyserCodes(texte) {
    try {
        const v = typeof texte === 'string' ? JSON.parse(texte) : texte;
        return Array.isArray(v?.codes) ? v.codes.filter(c => c && typeof c === 'object' && FORMAT.test(normaliser(c.code))) : [];
    } catch {
        return [];
    }
}

function trouverCode(codes, saisi) {
    const c = normaliser(saisi);
    return FORMAT.test(c) ? codes.find(x => normaliser(x.code) === c) || null : null;
}

const ids = l => new Set((Array.isArray(l) ? l : []).map(x => (x && typeof x === 'object' ? x.id : x)).filter(Boolean));

/** Une ligne (billet) est-elle touchée par le code ? Les pass ne le sont que choisis un par un ou si « pass » est coché. */
function concerne(def, ligne, destDe) {
    if (def.portee === 'billets') return ids(def.billets).has(ligne.id);
    if (ligne.pass && !def.pass) return false;
    if (def.portee === 'destinations') return ids(def.destinations).has(destDe[ligne.id]);
    return true;
}

/**
 * def : code de l'admin ; lignes : [{ id, montant (centimes, quantité comprise), pass }] ;
 * ctx : { auj 'AAAA-MM-JJ', destDe { billet → page destination }, usages }.
 * → { remise, eligible } en centimes, ou { erreur: inactif | expire | epuise | hors_portee }.
 */
function appliquerCode(def, lignes, { auj, destDe = {}, usages = 0 }) {
    const valeur = Number(def.valeur);
    if (def.actif === false || !Number.isFinite(valeur) || valeur <= 0 || !['pourcentage', 'montant', 'soiree'].includes(def.type)) return { erreur: 'inactif' };
    if (def.fin && auj > def.fin) return { erreur: 'expire' };
    if (Number.isInteger(def.max) && def.max > 0 && usages >= def.max) return { erreur: 'epuise' };
    const concernees = lignes.filter(l => concerne(def, l, destDe));
    const eligible = concernees.reduce((s, l) => s + (Number(l.montant) || 0), 0);
    if (eligible <= 0) return { erreur: 'hors_portee' };
    /* « N soirées offertes » (cadeau d'invitation) : le prix des N entrées les plus chères des soirées concernées */
    if (def.type === 'soiree') {
        const entrees = concernees.flatMap(l => { const u = Number(l.unite) || 0; const q = u > 0 ? Math.max(1, Math.round((Number(l.montant) || 0) / u)) : 0; return Array(q).fill(u); });
        const offert = entrees.sort((a, b) => b - a).slice(0, Math.max(1, Math.floor(valeur))).reduce((s, u) => s + u, 0);
        return { remise: Math.min(offert, eligible), eligible };
    }
    const brute = def.type === 'pourcentage' ? Math.round(eligible * Math.min(valeur, REMISE_MAX) / 100) : Math.round(valeur * 100);
    return { remise: Math.min(brute, eligible), eligible };
}

const cleUsage = (code, session) => `${PREFIXE_USAGE}${normaliser(code)}:${session}`;

function usagesParCode(cles) {
    const n = {};
    for (const k of cles) {
        if (!String(k).startsWith(PREFIXE_USAGE)) continue;
        const code = String(k).slice(PREFIXE_USAGE.length).split(':')[0];
        n[code] = (n[code] || 0) + 1;
    }
    return n;
}

/* ---- lectures et écritures (client Supabase) ---- */

async function lireCodes(supabase) {
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', CLE).maybeSingle();
    if (error) throw error;
    return analyserCodes(data?.value);
}

async function compterUsages(supabase, code) {
    const { count, error } = await supabase.from('app_settings').select('key', { count: 'exact', head: true }).like('key', `${PREFIXE_USAGE}${normaliser(code)}:%`);
    if (error) throw error;
    return count || 0;
}

/** Code limité : garde une place pour la session de paiement qui vient d'être créée ; false s'il n'en reste pas.
 *  Sans cela, plusieurs paiements ouverts ensemble passeraient tous avec un code à usage unique.
 *  Code à un seul usage : le dernier paiement ouvert remplace les précédents (le client a recommencé) ; `fermer(session)`
 *  rend false si cet ancien paiement est déjà fait. `precedente` : paiement que ce même client vient de quitter, remplacé. Code à N usages : premier arrivé, premier servi. */
async function retenir(supabase, { code, max, session, expire, precedente = '' }, fermer, maintenant = Date.now()) {
    const c = normaliser(code), cle = s => `${PREFIXE_ATTENTE}${c}:${s}`;
    const ok = ({ data, error }) => { if (error) throw error; return data || []; };
    const oublier = async sessions => { if (sessions.length) ok(await supabase.from('app_settings').delete().in('key', sessions.map(cle))); };
    ok(await supabase.from('app_settings').upsert({ key: cle(session), value: JSON.stringify({ le: maintenant, expire }) }, { onConflict: 'key' }));
    const [payees, ouvertes] = (await Promise.all([PREFIXE_USAGE, PREFIXE_ATTENTE].map(p => toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', `${p}${c}:%`).order('key'))))).map((r, i) => r.filter(l => l.key.startsWith([PREFIXE_USAGE, PREFIXE_ATTENTE][i] + c + ':')));
    const faites = new Set(payees.map(l => l.key.split(':').pop()));
    const attente = ouvertes.map(l => { let v = {}; try { v = JSON.parse(l.value) || {}; } catch { /* clé illisible : finie */ } return { session: l.key.split(':').pop(), le: Number(v.le) || 0, expire: Number(v.expire) || 0 }; });
    let vives = attente.filter(a => a.expire > maintenant && !faites.has(a.session)).sort((a, b) => a.le - b.le || (a.session < b.session ? -1 : 1));
    await oublier(attente.filter(a => !vives.includes(a)).map(a => a.session));
    if (precedente !== session && vives.some(a => a.session === precedente) && await fermer(precedente)) {
        await oublier([precedente]);
        vives = vives.filter(a => a.session !== precedente);
    }
    const places = max - faites.size, rang = vives.findIndex(a => a.session === session);
    let prise = places > 0 && rang >= 0;
    if (prise && max === 1) {
        prise = rang === vives.length - 1;
        for (const a of prise ? vives.slice(0, rang) : []) {
            if (!(await fermer(a.session))) { prise = false; break; }
            await oublier([a.session]);
        }
    } else if (prise) prise = rang < places;
    if (!prise) await oublier([session]);
    return prise;
}

/** Billet → page destination (festival) qui le vend ; billets du même préfixe rangés avec elle. */
async function destinationsDesBillets(supabase) {
    const { billetsDePage } = require('./ventes-tableau');
    const { data: idx, error } = await supabase.from('app_settings').select('value').eq('key', 'site:index').maybeSingle();
    if (error) throw error;
    let index = [];
    try { index = JSON.parse(idx?.value || '[]'); } catch { index = []; }
    const vues = (Array.isArray(index) ? index : []).filter(p => p && ['festival', 'evenement'].includes(p.modele) && p.statut !== 'archive' && /^[a-z0-9_-]{1,80}$/.test(p.id));
    if (!vues.some(p => p.modele === 'festival')) return {};
    const { data, error: e2 } = await supabase.from('app_settings').select('key, value').in('key', vues.map(p => `site:page:en:${p.id}`));
    if (e2) throw e2;
    const contenus = new Map();
    for (const l of data || []) { try { contenus.set(l.key.slice('site:page:en:'.length), JSON.parse(l.value)); } catch { /* page illisible : celle du dépôt */ } }
    const destDe = {}, parPrefixe = {};
    const prefixe = id => String(id).replace(/^site_/, '').split('_')[0];
    for (const p of (await import('./site/programmes.mjs')).programmes(vues, contenus)) {
        const { soirees, pass } = billetsDePage(p.contenu);
        for (const b of [...soirees, ...pass]) { destDe[b] ??= p.id; parPrefixe[prefixe(b)] ??= p.id; }
    }
    return new Proxy(destDe, { get: (o, id) => (typeof id === 'string' ? o[id] ?? parPrefixe[prefixe(id)] : undefined) });
}

/** Webhook : paiement réussi avec un code de l'admin → une clé par session (rejouer le webhook ne compte pas deux fois). */
async function noterUsage(supabase, session) {
    const m = session && session.metadata;
    const code = normaliser(m && m.promo_code);
    if (!FORMAT.test(code) || !session.id) return;
    const valeur = JSON.stringify({ code, session: session.id, remise: Number(m.promo_remise) || 0, devise: session.currency || '', le: new Date().toISOString() });
    const { error } = await supabase.from('app_settings').upsert({ key: cleUsage(code, session.id), value: valeur, updated_at: new Date().toISOString(), updated_by: 'paiement' }, { onConflict: 'key' });
    if (error) throw error;
}

module.exports = { CLE, PREFIXE_USAGE, FORMAT, REMISE_MAX, normaliser, analyserCodes, trouverCode, appliquerCode, cleUsage, usagesParCode, lireCodes, compterUsages, retenir, destinationsDesBillets, noterUsage };
