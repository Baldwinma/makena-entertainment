// Segments de destinataires pour les agents IA de Makena Business : des NOMBRES seulement, jamais une adresse.
// Sources : commandes payées (event_orders) et leurs billets valides (event_tickets), listes courtes (app_settings site:liste:*).
const { cle: cleDesinscrit } = require('./desinscription');
const ADRESSE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEBUT_2027 = '2027-01-01';
const FIXES = ['liste:notif', 'liste:attente', 'liste:membres', 'anciens'];

const normaliser = v => String(v || '').trim().toLowerCase();
const valide = v => ADRESSE.test(v) && v.length <= 254;

/** Clé de segment admise : une clé fixe, ou acheteurs:<slug> / acheteurs_sauf:<slug> d'une soirée existante. */
function segmentConnu(cle, slugs = []) {
    const k = String(cle || '');
    if (FIXES.includes(k)) return true;
    const m = /^(acheteurs|acheteurs_sauf):([a-z0-9_-]{1,80})$/.exec(k);
    return !!m && slugs.includes(m[2]);
}

/** { commandes, billets, listes, slugs, desinscrits } → { <clé>: nombre de personnes distinctes }.
 *  desinscrits : Set de clés (desinscription.cle) ; ces adresses ne sont comptées dans aucun segment. */
function calculerSegments({ commandes = [], billets = [], listes = [], slugs = [], desinscrits = new Set() } = {}) {
    const actif = email => valide(email) && !desinscrits.has(cleDesinscrit(email));
    const commande = new Map();
    for (const c of commandes) {
        const email = normaliser(c.customer_email);
        if (actif(email)) commande.set(c.id, { email, jour: String(c.purchased_at || '').slice(0, 10) });
    }
    const parSoiree = new Map(slugs.map(s => [s, new Set()]));
    const tous = new Set(), recents = new Set(), anciens = new Set();
    for (const b of billets) {
        if (b.status && b.status !== 'valid') continue;
        const c = commande.get(b.order_id);
        if (!c || !b.ticket_id) continue;
        if (!parSoiree.has(b.ticket_id)) parSoiree.set(b.ticket_id, new Set());
        parSoiree.get(b.ticket_id).add(c.email);
        tous.add(c.email);
        (c.jour >= DEBUT_2027 ? recents : anciens).add(c.email);
    }
    const parListe = { notif: new Set(), attente: new Set(), membres: new Set() };
    for (const l of listes) {
        const type = String(l.liste || '').split(':')[0], email = normaliser(l.email);
        if (parListe[type] && actif(email)) parListe[type].add(email);
    }
    const r = {
        'liste:notif': parListe.notif.size, 'liste:attente': parListe.attente.size, 'liste:membres': parListe.membres.size,
        anciens: [...anciens].filter(e => !recents.has(e)).length,
    };
    for (const [slug, set] of parSoiree) {
        r[`acheteurs:${slug}`] = set.size;
        r[`acheteurs_sauf:${slug}`] = [...tous].filter(e => !set.has(e)).length;
    }
    return r;
}

module.exports = { FIXES, segmentConnu, calculerSegments, normaliser, valide };
