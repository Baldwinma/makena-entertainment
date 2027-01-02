// Billets ajoutés depuis l'admin du site (app_settings « site:billets »).
// Ils complètent le catalogue du code (ticket-catalog.js) sans jamais en remplacer un : identifiants « site_… » seulement.
// Format enregistré par l'admin : { id, nom, description, devise usd|eur (usd par défaut), date AAAA-MM-JJ, heure, lieu, actif, paliers: [{ id tier_N, nom, prix, capacite, seuil }] }.
// L'identifiant de palier est stable (attribué par l'admin, jamais réutilisé) : prix modifiés et ventes y sont rattachés.
const { setSiteTickets, setGroupesPass, setVentePages, setPaliersSite, tiersDuCode } = require('./ticket-catalog');
const fins = require('./fin-releases');

const CACHE_MS = 60 * 1000;
const ECHEC_MS = 10 * 1000; // base en panne : pas de nouvel essai avant 10 s (pas d'attente à chaque requête)
const DELAI_MS = 2500;
const MOIS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ID = /^site_[a-z0-9_]{1,60}$/;
const ID_PALIER = /^tier_[0-9]{1,6}$/;
const ID_INCLUS = /^[a-z0-9_]{1,65}$/;

let chargeA = -Infinity;
let echecA = -Infinity;

function dateOk(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(v + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
const texte = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const entierOuNull = v => (v === null || v === undefined || v === '' ? null : Number.isInteger(v) && v >= 0 ? v : NaN);

/** Soirées d'un pass (champ inclut) : [] pour un billet simple, null si invalide (moins de 2, doublon, lui-même). */
function soireesIncluses(b) {
    if (!Array.isArray(b.inclut) || b.inclut.length === 0) return [];
    const ids = b.inclut.map(x => (x && typeof x.billet === 'string' ? x.billet : ''));
    if (ids.length < 2 || ids.some(id => !ID_INCLUS.test(id) || id === b.id) || new Set(ids).size !== ids.length) return null;
    return ids;
}

/** Billet de l'admin → définition au format du catalogue, ou null s'il est invalide. */
function versCatalogue(b) {
    if (!b || typeof b !== 'object' || !ID.test(b.id) || !texte(b.nom, 200) || !dateOk(b.date)) return null;
    if (!Array.isArray(b.paliers) || b.paliers.length === 0) return null;
    const tiers = [];
    for (const [i, p] of b.paliers.entries()) {
        const amount = Math.round(Number(p && p.prix) * 100);
        const capacity = entierOuNull(p && p.capacite);
        const seuil = entierOuNull(p && p.seuil);
        if (!texte(p && p.nom, 80) || !Number.isFinite(amount) || amount < 0 || amount > 10000000 || Number.isNaN(capacity) || Number.isNaN(seuil)) return null;
        const id = p.id && ID_PALIER.test(p.id) ? p.id : `tier_${i + 1}`;
        if (tiers.some(t => t.id === id)) return null;
        tiers.push({ id, name: texte(p.nom, 80), amount, capacity, lowInventoryThreshold: seuil === null ? 10 : seuil });
    }
    const inclus = soireesIncluses(b);
    if (inclus === null) return null;
    const [a, m, j] = b.date.split('-').map(Number);
    return {
        id: b.id,
        name: texte(b.nom, 200),
        description: texte(b.description, 1000),
        amount: tiers[0].amount,
        currency: b.devise === 'eur' ? 'eur' : 'usd',
        date: `${MOIS[m - 1]} ${j}, ${a}`,
        time: texte(b.heure, 80),
        location: texte(b.lieu, 200),
        siteActive: b.actif === true,
        tiers,
        ...(inclus.length ? { includedEventIds: inclus, compteParReservations: true } : {})
    };
}

/** Remplace les billets du site dans le catalogue ; rend ceux qui ont été retenus. */
function appliquer(liste) {
    const retenus = (Array.isArray(liste) ? liste : []).map(versCatalogue).filter(Boolean);
    setSiteTickets(retenus);
    return retenus;
}

/* Releases des billets du code changées dans l'admin (clé site:paliers) :
   { ticketId: [{ id, nom } (release du code) | { id plus_N, nom, montant (centimes), capacite (null : illimité) } (ajoutée)] }. */
const CLE_PALIERS = 'site:paliers';
const ID_AJOUT = /^plus_[0-9]{1,6}$/;
const MONTANT_MAX = 10000000;

/** Liste d'un billet → releases au format du catalogue ; null si invalide (billet du code inconnu, nom, prix, places, doublon). */
function paliersValides(ticketId, liste) {
    const code = tiersDuCode(ticketId);
    if (!code || !Array.isArray(liste) || !liste.length || liste.length > 30) return null;
    const ids = new Set(code.map(t => t.id)), vus = new Set(), tiers = [];
    for (const p of liste) {
        const nom = texte(p && p.nom, 80);
        if (!nom || !p || typeof p.id !== 'string' || vus.has(p.id)) return null;
        vus.add(p.id);
        if (ids.has(p.id)) { tiers.push({ id: p.id, name: nom }); continue; }
        const capacite = entierOuNull(p.capacite);
        if (!ID_AJOUT.test(p.id) || !Number.isInteger(p.montant) || p.montant < 0 || p.montant > MONTANT_MAX || Number.isNaN(capacite)) return null;
        tiers.push({ id: p.id, name: nom, amount: p.montant, capacity: capacite, lowInventoryThreshold: 10 });
    }
    return tiers;
}

/** Valeur enregistrée → { ticketId: releases } ; les billets invalides sont ignorés (le code reste). */
function lirePaliers(valeur) {
    let v = valeur;
    try { if (typeof v === 'string') v = JSON.parse(v); } catch { return {}; }
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const map = {};
    for (const [id, liste] of Object.entries(v)) { const t = paliersValides(id, liste); if (t) map[id] = t; }
    return map;
}

/** Pages destination publiées → { passId: programme } (les soirées de la page entrent dans ses pass). */
function groupesDesPages(pages) {
    const map = {};
    for (const d of Array.isArray(pages) ? pages : []) {
        const prog = d && Array.isArray(d.evenements) ? d.evenements.filter(ev => ev && typeof ev.billet_id === 'string').map(ev => ({ billet_id: ev.billet_id, type: ev.type })) : [];
        for (const p of (d && d.packages && Array.isArray(d.packages.liste) ? d.packages.liste : [])) {
            if (p && typeof p.billet_id === 'string' && prog.length) map[p.billet_id] = prog;
        }
    }
    return map;
}

/** Pages publiées → ce qu'elles vendent et leur statut : [{ groupe, statut, ouverture, billets: [{ id, ouverture }] }]. */
function venteDesPages(pages) {
    const id = x => (x && typeof x.billet_id === 'string' && x.billet_id ? x.billet_id : '');
    const date = x => (typeof x === 'string' ? x : '');
    return (Array.isArray(pages) ? pages : []).filter(d => d && typeof d === 'object').map(d => {
        const groupe = Array.isArray(d.evenements);
        const billets = groupe
            ? [
                ...d.evenements.flatMap(ev => [id(ev), ...(Array.isArray(ev && ev.autres_billets) ? ev.autres_billets.map(id) : [])].filter(Boolean).map(b => ({ id: b, ouverture: date(ev.ouverture) }))),
                ...(d.packages && Array.isArray(d.packages.liste) ? d.packages.liste.map(id).filter(Boolean).map(b => ({ id: b, ouverture: '' })) : [])
            ]
            : (id(d) ? [{ id: id(d), ouverture: '' }] : []);
        return { groupe, statut: String(d.statut || ''), ouverture: date(d.ouverture), billets };
    }).filter(p => p.billets.length);
}

/** Programmes complétés → billet : identifiant de sa destination (dates limites communes). */
function destinationsDesProgrammes(progs) {
    const map = new Map();
    for (const { id, contenu } of progs) for (const p of venteDesPages([contenu])) for (const b of p.billets) if (!map.has(b.id)) map.set(b.id, id);
    return map;
}

/** Ce que vend une destination : son programme enregistré, et les soirées que leur page y ajoute (auto). Page du dépôt jamais republiée : ces soirées seules. */
function venteDuProgramme({ contenu, brut, ajoutes, depot }) {
    const plus = contenu.evenements.filter(ev => ajoutes.has(ev.billet_id));
    return venteDesPages([{ ...contenu, evenements: [...(depot ? [] : brut), ...plus], packages: depot ? null : contenu.packages }])
        .map(p => ({ ...p, billets: p.billets.map(b => (ajoutes.has(b.id) ? { ...b, auto: true } : b)) }));
}

/** Programme des destinations publiées (pass du groupe) ; en cas d'échec, les groupes connus restent. */
async function chargerGroupes(lire) {
    try {
        const index = JSON.parse((await lire(['site:index']))[0]?.value || 'null');
        const vues = (Array.isArray(index) ? index : []).filter(p => p && (p.modele === 'festival' || p.modele === 'evenement') && (p.statut === 'publie' || p.statut === 'archive') && /^[a-z0-9_-]{1,80}$/.test(p.id));
        const archives = new Set(vues.filter(p => p.statut === 'archive').map(p => `site:page:en:${p.id}`)), ids = vues.map(p => p.id);
        if (!ids.length) { setVentePages([]); fins.definirDestinations(null); return setGroupesPass({}); }
        const toutes = await lire(ids.map(id => `site:page:en:${id}`)), lireDe = l => { try { return JSON.parse(l.value); } catch { return null; } };
        const contenus = new Map(toutes.map(l => [l.key.slice('site:page:en:'.length), lireDe(l)]).filter(([, c]) => c && typeof c === 'object'));
        const progs = (await import('./site/programmes.mjs')).programmes(vues, contenus);
        setGroupesPass(groupesDesPages(progs.filter(p => !p.depot || p.ajoutes.size).map(p => p.contenu)));
        /* page archivée : ses billets ne se vendent plus, sauf par une page en ligne */
        const fermees = venteDesPages(toutes.filter(l => archives.has(l.key)).map(lireDe));
        /* page du dépôt jamais republiée dans l'Admin : en ligne elle aussi, ses billets restent comme avant */
        const defauts = fermees.length ? (await import('./site/defauts.gen.mjs')).DEFAUTS : {}, lues = new Set(toutes.map(l => l.key));
        const ailleurs = new Set(venteDesPages(Object.entries(defauts).filter(([id]) => !archives.has(`site:page:en:${id}`) && !lues.has(`site:page:en:${id}`)).map(([, d]) => d)).flatMap(p => p.billets.map(b => b.id)));
        const soirees = vues.filter(p => p.statut === 'publie' && p.modele === 'evenement').map(p => contenus.get(p.id));
        setVentePages([...progs.flatMap(venteDuProgramme), ...venteDesPages(soirees), ...fermees.map(p => ({ ...p, archive: true, billets: p.billets.filter(b => !ailleurs.has(b.id)) }))]);
        fins.definirDestinations(destinationsDesProgrammes(progs.filter(p => !p.depot || p.ajoutes.size)));
    } catch (error) {
        console.error('programme des destinations non chargé :', error.message);
    }
}

const CLE_BILLETS = 'site:billets';
/** Pages du site : billets et releases de l'Admin lus par le lecteur de la page (texte JSON) ; illisible : les derniers connus restent. */
function definirPourPages({ billets, paliers }) {
    if (billets !== undefined) try { appliquer(billets ? JSON.parse(billets) : []); } catch (e) { console.error('site:billets illisible :', e.message); }
    if (paliers !== undefined) setPaliersSite(lirePaliers(paliers));
}

/** Lit site:billets (cache 60 s). Ne lève jamais : en cas d'échec, la dernière liste connue reste. */
async function chargerBilletsSite({ env = process.env, f = fetch, maintenant = Date.now() } = {}) {
    if (maintenant - chargeA < CACHE_MS) return true;
    if (maintenant - echecA < ECHEC_MS) return false;
    const url = env.SUPABASE_URL, cle = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !cle) return false;
    try {
        const r = await f(`${url}/rest/v1/app_settings?select=value&key=eq.${encodeURIComponent('site:billets')}`, {
            headers: { apikey: cle, Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(DELAI_MS)
        });
        if (!r.ok) throw new Error('app_settings ' + r.status);
        const lignes = await r.json();
        appliquer(lignes[0] ? JSON.parse(lignes[0].value) : []);
        await Promise.all([chargerPaliers(url, cle, f), chargerFins({ env, f })]);
        await chargerGroupes(async cles => {
            const q = cles.length === 1 ? `key=eq.${encodeURIComponent(cles[0])}` : `key=in.(${encodeURIComponent(cles.map(k => `"${k}"`).join(','))})`;
            const rr = await f(`${url}/rest/v1/app_settings?select=key,value&${q}`, { headers: { apikey: cle, Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(DELAI_MS) });
            if (!rr.ok) throw new Error('app_settings ' + rr.status);
            return rr.json();
        });
        chargeA = maintenant;
        return true;
    } catch (error) {
        console.error('site:billets non chargé :', error.message);
        echecA = maintenant;
        return false;
    }
}

/** Releases changées dans l'admin ; en cas d'échec, les dernières connues restent. */
async function chargerPaliers(url, cle, f) {
    try {
        const r = await f(`${url}/rest/v1/app_settings?select=key,value&key=eq.${encodeURIComponent(CLE_PALIERS)}`, { headers: { apikey: cle, Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(DELAI_MS) });
        if (!r.ok) throw new Error('app_settings ' + r.status);
        const lignes = await r.json();
        const ligne = Array.isArray(lignes) ? lignes.find(l => l && l.key === CLE_PALIERS) : null;
        setPaliersSite(lirePaliers(ligne ? ligne.value : null));
    } catch (error) {
        console.error('site:paliers non chargé :', error.message);
    }
}

/** Dates limites des releases (écran Billetterie) ; en cas d'échec, les dernières connues restent. */
async function chargerFins({ env = process.env, f = fetch } = {}) {
    const url = env.SUPABASE_URL, cle = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !cle) return;
    try {
        const r = await f(`${url}/rest/v1/app_settings?select=key,value&key=eq.${encodeURIComponent(fins.CLE)}`, { headers: { apikey: cle, Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(DELAI_MS) });
        if (!r.ok) throw new Error('app_settings ' + r.status);
        const lignes = await r.json();
        const ligne = Array.isArray(lignes) ? lignes.find(l => l && l.key === fins.CLE) : null;
        fins.definir(ligne ? ligne.value : null);
        fins.noterDirecte();
    } catch (error) {
        console.error('site:fin-releases non chargé :', error.message);
    }
}

function oublierCache() {
    fins.noterDirecte(-Infinity); chargeA = -Infinity; echecA = -Infinity; }

module.exports = { CLE_BILLETS, definirPourPages, appliquer, chargerBilletsSite, chargerFins, groupesDesPages, oublierCache, venteDesPages, versCatalogue, CLE_PALIERS, paliersValides, lirePaliers };
