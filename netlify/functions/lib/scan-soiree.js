// Scan : le billet est-il pour la soirée choisie ? Par identifiant de soirée (ticket_id), jamais par le seul nom :
// deux soirées peuvent porter le même nom du catalogue (« Brunch & Day Party » du 6 et du 13 juin).
const { getTicketDefinition } = require('./ticket-catalog');

const norme = n => String(n || '').trim().toLowerCase();

/** `choix` = { eventId, eventName } envoyés par l'écran Scan. Sans eventId (ancien écran) : comparaison par nom. */
function bonneSoiree(ticket, { eventId, eventName } = {}) {
    if (eventId) {
        if (ticket.ticket_id) return ticket.ticket_id === eventId;
        const def = getTicketDefinition(eventId); // ancien billet sans identifiant : nom du catalogue de la soirée choisie
        return norme(ticket.event_name) === norme(def ? def.name : eventName);
    }
    return !eventName || norme(ticket.event_name) === norme(eventName);
}

module.exports = { bonneSoiree };
