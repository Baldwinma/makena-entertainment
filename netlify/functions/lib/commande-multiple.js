// Une commande peut contenir plusieurs soirées (ou un pass et une soirée) : event_orders n'a alors qu'une ligne,
// avec les noms séparés par « , ». Ici on retrouve, billet par billet, ce qui appartient à quoi et sa part du prix payé.
const { repartir } = require('./agent-ventes');
const { genre, lettrePass } = require('./code-pass');

const nombreDe = d => (d.choix ? d.choix.nombre : d.includedEventIds.length) || 1;
const nomsDe = commande => new Set(String((commande && commande.event_name) || '').split(', ').filter(Boolean));
const GENRES = { V: 'vip', E: 'elite', X: 'trois' };
const montantDe = b => Number(b.ticket_tier_amount) || 0;

/** Pass de la commande qui a émis ce billet (même soirée, prix du pass) ; null pour un billet simple. */
function passDuBillet(b, noms, definitions) {
    const montant = montantDe(b), nom = b.ticket_tier_name;
    const prix = d => ((d && d.tiers) || []);
    const inclut = d => (d.choix && d.choix.soirees.includes(b.ticket_id)) || (Array.isArray(d.includedEventIds) && d.includedEventIds.includes(b.ticket_id));
    const couvre = d => noms.has(d.name) && inclut(d);
    /* la lettre du code dit le pass (V, E, X), quel que soit son prix aujourd'hui */
    const g = genre(b.ticket_code), duCode = g && definitions.filter(d => couvre(d) && GENRES[lettrePass(d)] === g);
    if (duCode && duCode.length === 1) return duCode[0];
    if (duCode && !duCode.length) {
        /* pass renommé depuis l'achat : la commande garde l'ancien nom, la lettre et la soirée suffisent s'il n'y en a qu'un */
        const l = definitions.filter(d => inclut(d) && GENRES[lettrePass(d)] === g);
        if (l.length === 1) return l[0];
    }
    const soiree = definitions.find(d => d.id === b.ticket_id);
    if (prix(soiree).some(t => Number(t.amount) === montant && t.name === nom)) return null;
    /* le prix exact d'abord : les pass ont les mêmes noms de release */
    const pass = definitions.find(d => couvre(d) && prix(d).some(t => Number(t.amount) === montant)) || definitions.find(d => couvre(d) && prix(d).some(t => t.name === nom));
    if (!pass || prix(pass).some(t => Number(t.amount) === montant) || !soiree || !noms.has(soiree.name)) return pass || null;
    /* prix changé depuis, et la commande a aussi un billet simple de cette soirée : le prix le plus proche décide */
    const ecart = d => Math.min(...prix(d).filter(t => t.name === nom).map(t => Math.abs(Number(t.amount) - montant)), Infinity);
    return ecart(soiree) < ecart(pass) ? null : pass;
}

/** Valeur d'un billet : sa part du pass, ou son prix. */
const valeurDuBillet = (b, pass) => Math.round(montantDe(b) / (pass ? nombreDe(pass) : 1));

/**
 * Commande de plusieurs lignes → une part par soirée ou pass : [{ evenement, quantite, montant, billets: [{ ...b, valeur }] }].
 * La somme des montants est exactement le prix payé. null pour une commande d'un seul article (ou sans billet émis).
 */
function decouper(commande, billets, definitions) {
    const nom = String((commande && commande.event_name) || '');
    if (!nom.includes(', ') || !billets || !billets.length || definitions.some(d => d.name === nom)) return null;
    const noms = nomsDe(commande);
    const passes = billets.map(b => passDuBillet(b, noms, definitions));
    const valeurs = repartir(Number(commande.amount_total) || 0, billets.map((b, i) => valeurDuBillet(b, passes[i])));
    const parts = new Map();
    billets.forEach((b, i) => {
        const pass = passes[i], id = pass ? pass.id : b.ticket_id || (definitions.find(d => d.name === b.event_name) || {}).id || '';
        const p = parts.get(id) || { evenement: id, pass, quantite: 0, montant: 0, billets: [] };
        p.montant += valeurs[i];
        p.billets.push({ ...b, valeur: valeurs[i] });
        parts.set(id, p);
    });
    return [...parts.values()].map(({ pass, ...p }) => ({ ...p, quantite: pass ? Math.max(1, Math.round(p.billets.length / nombreDe(pass))) : p.billets.length }));
}

/** Lit `colonne IN (valeurs)` par lots : une longue liste dépasserait la taille d'adresse acceptée par la base. */
async function parPaquets(valeurs, lire, taille = 100) {
    const lots = [];
    for (let i = 0; i < valeurs.length; i += taille) lots.push(valeurs.slice(i, i + taille));
    return (await Promise.all(lots.map(lire))).flat();
}

module.exports = { decouper, passDuBillet, valeurDuBillet, nomsDe, parPaquets };
