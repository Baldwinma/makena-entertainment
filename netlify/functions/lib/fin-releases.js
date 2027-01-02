// Date limite des releases (app_settings « site:fin-releases », écran Billetterie). Deux niveaux :
//  communs : une date par destination et par nom de release (« Community Release », le 31) ;
//  propres : un billet garde sa date, ou n'en a pas, quoi que dise la date commune.
// La release se ferme à la fin du jour choisi, à l'heure du lieu de la soirée ; la suivante s'ouvre toute seule.
// Une date seule ne ferme jamais une soirée : sans release suivante avec des places prévues, la release reste en vente.
// Un prix terminé ne revient pas : si les suivantes sont toutes vendues, la soirée est complète.
const { getTicketDefinition, getTicketTiers } = require('./ticket-catalog');
const { fuseauDuLieu, getEasternOffsetMinutes } = require('./fuseau');

const CLE = 'site:fin-releases';
const MODES = ['date', 'aucune'];
const JOUR_MS = 86400000;
const net = v => String(v ?? '').trim().toLowerCase();

let regles = { communs: [], propres: new Map() };
let directeA = -Infinity; /* dernière lecture par site-tickets (fonctions de vente) */
let destDe = null; /* billet → destination, lu dans les pages publiées ; null tant qu'elles ne sont pas lues */

function dateOk(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(v + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Valeur enregistrée (objet ou texte JSON) → règles en mémoire ; vide ou illisible : aucune date limite. */
function definir(valeur) {
    let v = valeur;
    try { if (typeof v === 'string') v = JSON.parse(v); } catch { v = null; }
    const liste = k => (v && Array.isArray(v[k]) ? v[k].filter(x => x && typeof x === 'object') : []);
    regles = {
        communs: liste('communs').filter(c => c.actif === true && dateOk(c.date) && net(c.release))
            .map(c => ({ destination: c.destination, release: net(c.release), date: c.date, billets: new Set(Array.isArray(c.billets) ? c.billets : []), paliers: new Set(Array.isArray(c.paliers) ? c.paliers : []) })),
        propres: new Map(liste('propres').filter(p => p.mode === 'aucune' || (p.mode === 'date' && dateOk(p.date))).map(p => [`${p.billet}:${p.palier}`, p.mode === 'date' ? p.date : null]))
    };
}

/** Les fonctions de vente lisent le réglage elles-mêmes : une page lue par elles ne le relit pas, et ne remet pas une valeur plus ancienne. */
const DIRECTE_MS = 90000;
function noterDirecte(instant = Date.now()) { directeA = instant; }
const luDirectement = () => Date.now() - directeA < DIRECTE_MS;

/** Billet → destination des pages publiées (Map) : une soirée ajoutée plus tard suit la date commune sans réenregistrer. */
function definirDestinations(map) { destDe = map instanceof Map ? map : null; }

/** Dernier jour de vente d'une release (AAAA-MM-JJ), ou null. */
function finDe(ticketId, tier) {
    const cle = `${ticketId}:${tier.id}`;
    if (regles.propres.has(cle)) return regles.propres.get(cle);
    const dest = destDe && destDe.get(ticketId);
    const ici = regles.communs.filter(x => (dest ? dest === x.destination : x.billets.has(ticketId)));
    /* par le nom, sinon par la release notée à l'enregistrement : renommée depuis, elle garde sa date */
    const c = ici.find(x => x.release === net(tier.name)) || ici.find(x => x.paliers.has(`${ticketId}--${tier.id}`));
    return c ? c.date : null;
}

/** Minuit à la fin du jour, à l'heure du fuseau (millisecondes). */
function instantFin(jour, fuseau) {
    const lendemain = Date.parse(jour + 'T00:00:00Z') + JOUR_MS;
    return lendemain - getEasternOffsetMinutes(new Date(lendemain), fuseau) * 60000;
}

/**
 * Releases comptées (soldOut, remaining…) → releases avec leurs dates limites, et la release en vente.
 * terminée : { termine, soldOut, remaining 0 } ; en vente avec une suite : { fin, finAuj } (dernier jour ; est-ce aujourd'hui).
 */
function appliquer(ticketId, lieu, tiers, maintenant = new Date()) {
    if (!regles.communs.length && !regles.propres.size) return { tiers, actif: (tiers.find(t => !t.soldOut) || {}).id || null };
    const fuseau = fuseauDuLieu(lieu), t0 = maintenant.getTime();
    const instants = tiers.map(t => { const jour = finDe(ticketId, t); return jour ? instantFin(jour, fuseau) : Infinity; });
    /* releases fermées par leur date à l'instant x, de la dernière à la première : il en reste toujours une ouverte après elles */
    const fermees = x => {
        const r = tiers.map(() => false);
        let suite = false;
        for (let i = tiers.length - 1; i >= 0; i--) { r[i] = suite && x >= instants[i]; if (!r[i] && tiers[i].capacity !== 0) suite = true; }
        return r;
    };
    const enVente = x => { const f = fermees(x); return tiers.findIndex((t, i) => !t.soldOut && !f[i]); };
    const finies = fermees(t0), i = enVente(t0);
    /* une date n'est annoncée que si une release suivante prend vraiment la place ce jour-là */
    const suite = i >= 0 && Number.isFinite(instants[i]) && t0 < instants[i] && enVente(instants[i]) > i;
    return {
        actif: i < 0 ? null : tiers[i].id,
        tiers: tiers.map((t, k) => (k === i
            ? (suite ? { ...t, fin: finDe(ticketId, t), finAuj: instants[i] - t0 <= JOUR_MS } : t)
            : finies[k] && !t.soldOut ? { ...t, soldOut: true, remaining: 0, lowInventory: false, termine: true } : t))
    };
}

/* ── pages du site : prix de départ (sans les ventes), à l'heure de la page ── */

/* Prix et places changés dans la Billetterie (table ticket_config_overrides), pour les pages seulement : les ventes lisent la table elles-mêmes. */
const CLE_PRIX = 'table:ticket_config_overrides';
let prixPages = new Map();
function definirPrix(valeur) {
    let l = valeur;
    try { if (typeof l === 'string') l = JSON.parse(l); } catch { return; }
    if (Array.isArray(l)) prixPages = new Map(l.filter(x => x && Number.isInteger(x.price_cents)).map(x => [`${x.ticket_id}:${x.tier_id}`, x]));
}
function avecPrix(id, b) {
    if (!b || !prixPages.size) return b;
    const avant = getTicketTiers(b);
    if (!avant.some(t => prixPages.has(`${id}:${t.id}`))) return b;
    const tiers = avant.map(t => { const o = prixPages.get(`${id}:${t.id}`); return o ? { ...t, amount: o.price_cents, capacity: o.capacity ?? null } : t; });
    return { ...b, amount: tiers[0].amount, tiers };
}

/** Releases d'un billet encore ouvertes selon les dates ; toujours au moins une. */
function paliersOuverts(billet) { return (billet && billet._ouverts) || getTicketTiers(billet); }

/** Billet du catalogue, avec le prix de la première release ouverte. Aucune release terminée : le billet tel quel. */
function billetCourant(ticketId, maintenant = new Date()) {
    const b = avecPrix(ticketId, getTicketDefinition(ticketId));
    if (!b) return b;
    const releases = getTicketTiers(b), vendables = releases.filter(t => t.capacity !== 0);
    /* release fermée à la main (0 place) : le prix de la suivante ; toutes fermées : le billet tel quel */
    if (!regles.communs.length && !regles.propres.size) return !vendables.length || vendables.length === releases.length ? b : { ...b, amount: vendables[0].amount, _ouverts: vendables };
    const { tiers } = appliquer(ticketId, b.location, getTicketTiers(b).map(t => ({ ...t, soldOut: false })), maintenant);
    const finis = new Set(tiers.filter(t => t.termine).map(t => t.id));
    const restantes = releases.filter(t => !finis.has(t.id)), places = restantes.filter(t => t.capacity !== 0), ouverts = places.length ? places : restantes;
    if (ouverts.length === releases.length) return b;
    return { ...b, amount: ouverts[0].amount, _ouverts: ouverts };
}

/** Prochain passage d'une date limite (millisecondes), Infinity sinon : durée de vie des pages en cache. */
function prochaineFin(maintenant = Date.now()) {
    const instants = [];
    const voir = (jour, lieu) => { const i = instantFin(jour, fuseauDuLieu(lieu)); if (i > maintenant) instants.push(i); };
    for (const c of regles.communs) for (const id of c.billets) { const b = getTicketDefinition(id); if (b) voir(c.date, b.location); }
    for (const [cle, jour] of regles.propres) { const b = jour && getTicketDefinition(cle.slice(0, cle.lastIndexOf(':'))); if (b) voir(jour, b.location); }
    return Math.min(Infinity, ...instants);
}

module.exports = { CLE, CLE_PRIX, definirPrix, MODES, dateOk, definir, noterDirecte, luDirectement, definirDestinations, finDe, instantFin, appliquer, paliersOuverts, billetCourant, prochaineFin };
