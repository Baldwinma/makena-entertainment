// Lecture des ventes pour les agents IA de Makena Business (fonction agent-lecture), en lecture seule.
// Compte les billets valides des commandes payées (une soirée d'un pass compte une entrée), par soirée, release et jour.
// Aucune donnée personnelle ne sort : ni nom, ni e-mail, ni téléphone, ni identifiant de commande ou de client.
// Montants en centimes, dans la devise de la soirée.
const crypto = require('crypto');
const { calculerSegments } = require('./agent-segments');

const JETON_MIN = 24;
const ENTETES = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

const json = (statusCode, body) => ({ statusCode, headers: ENTETES, body: JSON.stringify(body) });
const entier = v => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);

/** Date du catalogue (« June 5, 2027 » ou AAAA-MM-JJ) → AAAA-MM-JJ, ou null. */
function dateIso(v) {
    const s = String(v || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const t = Date.parse(`${s} 00:00 UTC`);
    return s && Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
}

/** Jauge de la soirée : somme des quantités des releases, null si l'une est illimitée ou inconnue. */
function jauge(tiers) {
    if (!tiers.length || tiers.some(t => !Number.isInteger(t.capacity))) return null;
    return tiers.reduce((s, t) => s + t.capacity, 0);
}

/** Releases dans l'ordre : vendus, restant (null si illimitée), release active (la première non épuisée), seuil d'alerte. */
function releasesDetaillees(tiers, billets, maintenant = Date.now()) {
    let activeTrouvee = false;
    /* rythme : billets des 7 derniers jours (jour d'achat strictement après aujourd'hui − 7) */
    const depuis = new Date(maintenant - 7 * 864e5).toISOString().slice(0, 10);
    return tiers.map(t => {
        const quantity = Number.isInteger(t.capacity) ? t.capacity : null;
        const sold = billets.filter(b => b.palier === t.id).length;
        const remaining = quantity == null ? null : Math.max(0, quantity - sold);
        const active = !activeTrouvee && remaining !== 0;
        if (active) activeTrouvee = true;
        return { id: t.id, name: t.name, price: entier(t.amount), quantity, sold, remaining, active,
            seuil: Number.isInteger(t.lowInventoryThreshold) ? t.lowInventoryThreshold : null,
            sold_last_7d: billets.filter(b => b.palier === t.id && b.jour > depuis).length };
    });
}

function resumerPourAgent({ definitions = [], commandes = [], billets = [], listes = [], desinscrits = new Set(), maintenant = Date.now() }) {
    const jourDeCommande = new Map(commandes.map(c => [c.id, String(c.purchased_at || '').slice(0, 10)]));
    const parSoiree = new Map();
    const soiree = (id, nom) => {
        if (!parSoiree.has(id)) parSoiree.set(id, { nom, billets: [] });
        return parSoiree.get(id);
    };
    for (const d of definitions) soiree(d.id, d.name);
    for (const b of billets) {
        if (b.status && b.status !== 'valid') continue;
        const jour = jourDeCommande.get(b.order_id);
        if (!jour || !b.ticket_id) continue; /* commande non payée ou inconnue */
        soiree(b.ticket_id, b.event_name || b.ticket_id).billets.push({ palier: b.ticket_tier_id || null, montant: entier(b.ticket_tier_amount), jour });
    }
    const defs = new Map(definitions.map(d => [d.id, d]));
    const events = [...parSoiree].map(([slug, { nom, billets: l }]) => {
        const def = defs.get(slug);
        const tiers = (def && def.tiers) || [];
        const jours = new Map();
        for (const b of l) {
            const j = jours.get(b.jour) || { date: b.jour, sold: 0, revenue: 0 };
            j.sold += 1; j.revenue += b.montant;
            jours.set(b.jour, j);
        }
        return {
            slug,
            name: (def && def.name) || nom,
            date: def ? dateIso(def.date) : null,
            capacity: jauge(tiers),
            currency: (def && def.currency) || null,
            sold: l.length,
            revenue: l.reduce((s, b) => s + b.montant, 0),
            releases: releasesDetaillees(tiers, l, maintenant),
            days: [...jours.values()].sort((a, b) => a.date.localeCompare(b.date)),
        };
    });
    const slugs = events.map(e => e.slug);
    return { generated_at: new Date(maintenant).toISOString(), events, segments: calculerSegments({ commandes, billets, listes, slugs, desinscrits }) };
}

/** Comparaison à temps constant (empreintes de même longueur). */
function memeJeton(a, b) {
    const h = x => crypto.createHash('sha256').update(String(x)).digest();
    return crypto.timingSafeEqual(h(a), h(b));
}

/** Requête → réponse. lire() rend { definitions, commandes, billets } ou lève une erreur. */
async function traiter(event, { env = process.env, lire, maintenant = Date.now() } = {}) {
    if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed' });
    const attendu = String(env.SITE_AGENT_TOKEN || '');
    if (attendu.length < JETON_MIN) return json(503, { error: 'Agent access not configured.' });
    const entetes = Object.fromEntries(Object.entries(event.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const recu = String(entetes['x-agent-token'] || '');
    if (!recu || !memeJeton(recu, attendu)) return json(401, { error: 'Unauthorized' });
    try {
        return json(200, resumerPourAgent({ ...(await lire()), maintenant }));
    } catch (err) {
        console.error('agent-lecture : lecture des ventes impossible', err.message);
        return json(500, { error: 'Could not read the sales.' });
    }
}

module.exports = { JETON_MIN, dateIso, jauge, resumerPourAgent, traiter };
