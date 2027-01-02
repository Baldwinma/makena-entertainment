// Places demandées à chaque soirée par un panier : billets simples + billets que les pass vont créer
// (mêmes règles que lib/process-checkout-session : soirées choisies, mode groupe, soirées incluses du VIP).
// Sert à refuser un paiement de pass dont une soirée n'a plus assez de places.
const { choixDuPass, getTicketDefinition, soireesIncluses } = require('./ticket-catalog');
const { getAvailabilityForTicket, getEventEndDatetime, listAvailability } = require('./tier-availability');

const BEAUCOUP = 4; /* au-delà, tout le catalogue en 6 lectures coûte moins que soirée par soirée */

const ajouter = (m, id, n) => m.set(id, (m.get(id) || 0) + n);

/** Map soirée → places. `items` = [{ ticketId, quantity }] validés ; packageEvents / packageMeta envoyés par le panier. */
function placesParSoiree(items, { packageEvents = {}, packageMeta = {} } = {}) {
    const m = new Map();
    for (const { ticketId, quantity } of items) {
        const q = Number(quantity) || 0;
        const def = getTicketDefinition(ticketId);
        if (!def || q < 1) continue;
        const choix = choixDuPass(ticketId);
        if (choix) {
            const g = packageMeta && packageMeta[ticketId];
            if (g && g.group_mode && choix.soirees.includes(g.group_event_id)) {
                ajouter(m, g.group_event_id, Math.min(Math.max(parseInt(g.group_count, 10) || 1, 1), choix.nombre * q));
                continue;
            }
            const brut = packageEvents && packageEvents[ticketId];
            const ids = (Array.isArray(brut) ? brut : []).filter(id => choix.soirees.includes(id)).slice(0, choix.nombre);
            ids.forEach(id => ajouter(m, id, q));
            continue;
        }
        const incluses = soireesIncluses(ticketId); /* soirées ajoutées au programme comprises : le pass en crée les billets */
        if (incluses && incluses.length) {
            incluses.forEach(id => ajouter(m, id, q));
            continue;
        }
        ajouter(m, ticketId, q);
    }
    return m;
}

/** Pass « au choix » payé sans toutes ses soirées (choix perdu, onglet rouvert) : { ticketId, nombre } ; null si tout est choisi.
 *  Sans ce contrôle le client paierait un pass et recevrait moins de billets. */
function choixManquant(items, { packageEvents, packageMeta } = {}) {
    for (const { ticketId } of items) {
        const choix = choixDuPass(ticketId);
        if (!choix) continue;
        const g = packageMeta && packageMeta[ticketId], brut = packageEvents && packageEvents[ticketId];
        if (g && g.group_mode && choix.soirees.includes(g.group_event_id)) continue;
        if ((Array.isArray(brut) ? brut : []).filter(id => choix.soirees.includes(id)).length < choix.nombre) return { ticketId, nombre: choix.nombre };
    }
    return null;
}

/** Places restantes d'une soirée, tous paliers confondus (null = sans limite). */
function placesRestantes(dispo) {
    if (!dispo || dispo.soldOut) return 0;
    let total = 0;
    for (const t of dispo.tiers || []) {
        if (t.remaining === null) return null;
        total += t.remaining;
    }
    return total;
}

/** Première soirée qui n'a pas assez de places : { id, reste, passee } ; null si tout passe. */
async function soireeManquante(supabase, besoins, lireDispo = null) {
    const connus = [...besoins].filter(([id]) => getTicketDefinition(id));
    let lues;
    if (!lireDispo && connus.length > BEAUCOUP) {
        const toutes = new Map((await listAvailability(supabase)).map(a => [a.ticketId, a]));
        lues = connus.map(([id]) => toutes.get(id));
    } else lues = await Promise.all(connus.map(([id]) => (lireDispo || getAvailabilityForTicket)(supabase, id)));
    for (const [i, [id, demande]] of connus.entries()) {
        const dispo = lues[i], reste = placesRestantes(dispo);
        if (reste !== null && demande > reste) return { id, reste, passee: !!(dispo && dispo.passee) };
    }
    return null;
}

/** Pass : première fin parmi ses soirées (choisies ou incluses) ; null pour une soirée seule ou sans date connue. */
function premiereFin(ticketId, packageEvents = []) {
    const besoins = placesParSoiree([{ ticketId, quantity: 1 }], { packageEvents: { [ticketId]: packageEvents || [] } });
    if (besoins.has(ticketId)) return null;
    const fins = [...besoins.keys()].map(getTicketDefinition).filter(Boolean).map(d => getEventEndDatetime(d.date, d.time, d.location)).filter(Boolean);
    return fins.length ? new Date(Math.min(...fins)) : null;
}

module.exports = { premiereFin, choixManquant, placesParSoiree, placesRestantes, soireeManquante };
