const { toutesLignes } = require('./lignes');
const { billetsVendus } = require('./billets-vendus');
const { getTicketDefinition, getTicketTiers, listTicketDefinitions, isSiteTicketActive, memeSoiree } = require('./ticket-catalog');
const { fuseauDuLieu, getEasternOffsetMinutes } = require('./fuseau');
const fins = require('./fin-releases');

const ACTIVE_TICKET_IDS = new Set([
    'dc_trio_pass',
    'dc_five_event_pass',
    'dc_full_fest_pass',
    'dc_party_pass',
    'dc_welcome_party',
    'dc_rnb_day_party',
    'dc_amapiano_vs_afrobeat',
    'dc_brunch_day_party',
    'dc_dancehall_soca_party',
    'dc_group_chat_linkup',
    'dc_last_last_after_party',
    'dc_all_white_boat_party',
    'dc_all_white_closing_party',
    'afriskii_all_access_pass',
    'afriskii_ski_pass'
]);

function getNowIso() {
    return new Date().toISOString();
}

function getLisbonDateKey(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Lisbon',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(date);

    const lookup = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${lookup.year}-${lookup.month}-${lookup.day}`;
}

function getTicketDateKey(dateText) {
    if (!dateText) {
        return null;
    }

    /* une période (« June 5 - June 13, 2027 », « June 5–13, 2027 ») compte par son dernier jour */
    const periode = String(dateText).trim().match(/^([A-Za-z]+)\s+\d{1,2}\s*[-–—]\s*(?:([A-Za-z]+)\s+)?(\d{1,2}),\s+(\d{4})$/);
    const match = periode
        ? [periode[0], periode[2] || periode[1], periode[3], periode[4]]
        : String(dateText).trim().match(/^([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})$/);
    if (!match) {
        return null;
    }

    const monthLookup = {
        january: '01',
        february: '02',
        march: '03',
        april: '04',
        may: '05',
        june: '06',
        july: '07',
        august: '08',
        september: '09',
        october: '10',
        november: '11',
        december: '12'
    };

    const month = monthLookup[match[1].toLowerCase()];
    if (!month) {
        return null;
    }

    return `${match[3]}-${month}-${match[2].padStart(2, '0')}`;
}

// Parses "3:30 AM", "11pm", "22:00" or "22h30" into minutes from midnight
function parseTimeToMinutes(timeStr) {
    const h24 = String(timeStr).trim().match(/^([01]?\d|2[0-4])(?::([0-5]\d)|h([0-5]\d)?)$/i);
    if (h24) return (Number(h24[1]) % 24) * 60 + Number(h24[2] || h24[3] || 0);
    const m = String(timeStr).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
    if (!m) return null;
    let hours = parseInt(m[1], 10);
    const minutes = parseInt(m[2] || '0', 10);
    const ampm = m[3].toUpperCase();
    if (ampm === 'PM' && hours !== 12) hours += 12;
    if (ampm === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
}

// Returns a UTC Date representing when the event ends, parsed from the ticket's date and time fields.
// Handles overnight events (e.g. "11 PM - 3:30 AM") by adding a day when end < start.
function getEventEndDatetime(dateText, timeText, lieu) {
    const dateKey = getTicketDateKey(dateText);
    if (!dateKey) return null;

    const [year, month, day] = dateKey.split('-').map(Number);

    let endMinutes = null;
    let startMinutes = null;

    if (timeText) {
        /* horaires saisis librement dans l'Admin : tiret court ou long, avec ou sans espaces, « to » */
        const bouts = timeText.split(/\s*[-–—]\s*|\s+to\s+/i);
        if (bouts.length === 2) {
            startMinutes = parseTimeToMinutes(bouts[0]);
            endMinutes = parseTimeToMinutes(bouts[1]);
        }
    }

    // Fall back to end of event day if time is missing or unparseable
    const minutesFromMidnight = endMinutes !== null ? endMinutes : 23 * 60 + 59;
    /* début illisible (« Doors 10 PM - 4 AM ») : une fin avant midi est celle du lendemain matin */
    const isNextDay = endMinutes !== null && (startMinutes !== null ? endMinutes < startMinutes : endMinutes < 12 * 60);

    // Compute UTC offset for America/New_York on the event date
    const approxDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    const offsetMinutes = getEasternOffsetMinutes(approxDate, fuseauDuLieu(lieu));

    // UTC = local_time - offset
    let utcMs = Date.UTC(year, month - 1, day, 0, 0, 0)
        + minutesFromMidnight * 60 * 1000
        - offsetMinutes * 60 * 1000;

    if (isNextDay) {
        utcMs += 24 * 60 * 60 * 1000;
    }

    return new Date(utcMs);
}

/** Vrai dès que la soirée (ou le dernier jour d'un pass) est terminée ; billet inconnu ou date illisible : faux. */
function soireeFinie(ticketId, maintenant = new Date()) {
    const t = getTicketDefinition(ticketId), fin = t && getEventEndDatetime(t.date, t.time, t.location);
    return !!fin && fin <= maintenant;
}

function buildAvailability(ticketId, ticket, soldTickets = [], reservations = [], overrideMap = new Map(), soldOutDelayHours = 24, now = new Date()) {
    const tiers = getTicketTiers(ticket);
    /* Portimão 2027 (soirées et pass) : en vente */
    const isWhitelistedEvent = ACTIVE_TICKET_IDS.has(ticketId) || /^pt27_/.test(ticketId) || isSiteTicketActive(ticketId);

    const eventEnd = getEventEndDatetime(ticket.date, ticket.time, ticket.location);
    const isPastEvent = eventEnd
        ? now > new Date(eventEnd.getTime() + soldOutDelayHours * 60 * 60 * 1000)
        : (getTicketDateKey(ticket.date) ? getTicketDateKey(ticket.date) < getLisbonDateKey(now) : false);

    if (!isWhitelistedEvent || isPastEvent) {
        return {
            ticketId,
            name: ticket.name,
            date: ticket.date,
            time: ticket.time,
            location: ticket.location,
            tiers: tiers.map(tier => ({
                id: tier.id,
                name: tier.name,
                amount: tier.amount,
                currency: tier.currency || ticket.currency,
                capacity: tier.capacity,
                sold: tier.capacity || 0,
                reserved: 0,
                remaining: 0,
                soldOut: true,
                lowInventory: false,
                active: false
            })),
            activeTier: null,
            soldOut: true,
            /* soirée fermée ou passée : sold = capacity est une convention, pas une vente réelle */
            fermee: true,
            ...(isPastEvent ? { passee: true } : {})
        };
    }

    const soldByTier = new Map();
    const reservedByTier = new Map();
    const firstTierId = tiers[0] && tiers[0].id;

    soldTickets.forEach(ticketRecord => {
        const tierId = ticketRecord.ticket_tier_id || firstTierId;
        soldByTier.set(tierId, (soldByTier.get(tierId) || 0) + 1);
    });

    reservations.forEach(reservation => {
        const tierId = reservation.tier_id || firstTierId;
        reservedByTier.set(tierId, (reservedByTier.get(tierId) || 0) + Number(reservation.quantity || 0));
    });

    const comptes = tiers.map(tier => {
        const override = overrideMap.get(tier.id);
        const effectiveCapacity = override ? override.capacity : tier.capacity;
        const effectiveAmount = override && override.price_cents !== null ? override.price_cents : tier.amount;

        const sold = soldByTier.get(tier.id) || 0;
        const reserved = reservedByTier.get(tier.id) || 0;
        const used = sold + reserved;
        const remaining = Number.isInteger(effectiveCapacity) ? Math.max(effectiveCapacity - used, 0) : null;
        const soldOut = remaining === 0;
        const lowInventory = remaining !== null && remaining > 0 && remaining <= tier.lowInventoryThreshold;

        return {
            id: tier.id,
            name: tier.name,
            amount: effectiveAmount,
            currency: tier.currency || ticket.currency,
            capacity: effectiveCapacity,
            sold,
            reserved,
            remaining,
            soldOut,
            lowInventory,
            active: false
        };
    });
    /* dates limites de l'admin : une release terminée laisse la place à la suivante (affichage et paiement) */
    const { tiers: tierAvailability, actif: activeTierId } = fins.appliquer(ticketId, ticket.location, comptes, now);

    return {
        ticketId,
        name: ticket.name,
        date: ticket.date,
        time: ticket.time,
        location: ticket.location,
        tiers: tierAvailability.map(tier => ({
            ...tier,
            active: tier.id === activeTierId
        })),
        activeTier: tierAvailability.find(tier => tier.id === activeTierId) || null,
        soldOut: !activeTierId
    };
}

async function getSoldOutDelayHours(supabase) {
    const { data, error } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'sold_out_delay_hours')
        .limit(1);
    /* réglage illisible : on ne devine pas, l'appelant répond par une erreur */
    if (error) throw error;
    return (data && data.length > 0) ? (parseFloat(data[0].value) || 24) : 24;
}

async function getAvailabilityForTicket(supabase, ticketId, preloadedOverrides = null, preloadedSoldOutDelayHours = null) {
    const ticket = getTicketDefinition(ticketId);
    if (!ticket) {
        return null;
    }

    let overridesPromise;
    if (preloadedOverrides !== null) {
        overridesPromise = Promise.resolve(preloadedOverrides);
    } else {
        overridesPromise = supabase
            .from('ticket_config_overrides')
            .select('tier_id, price_cents, capacity')
            .eq('ticket_id', ticketId)
            .then(({ data, error }) => {
                /* prix de l'admin illisibles : jamais le prix d'origine à la place */
                if (error) throw error;
                const map = new Map();
                (data || []).forEach(o => map.set(o.tier_id, o));
                return map;
            });
    }

    const delayHoursPromise = preloadedSoldOutDelayHours !== null
        ? Promise.resolve(preloadedSoldOutDelayHours)
        : getSoldOutDelayHours(supabase);

    const [soldTickets, reservations, overrideMap, soldOutDelayHours] = await Promise.all([
        /* pass dont les billets portent le nom des soirées : ventes lues sur les réservations payées */
        ticket.compteParReservations
            ? toutesLignes(() => supabase
                .from('event_ticket_reservations')
                .select('tier_id, quantity')
                .eq('ticket_id', ticketId)
                .eq('status', 'paid')
                .order('id'))
                .then(l => l.flatMap(x => Array.from({ length: Math.max(0, Number(x.quantity) || 0) }, () => ({ ticket_tier_id: x.tier_id }))))
            : billetsVendus(supabase, { colonnes: 'ticket_tier_id, ticket_id, event_name, event_date', ids: [ticketId], noms: [ticket.name] })
                /* même nom ≠ même soirée (2026/2027, deux brunchs) : seuls les billets de cette soirée comptent */
                .then(l => l.filter(x => memeSoiree(x, ticketId))),
        toutesLignes(() => supabase
            .from('event_ticket_reservations')
            .select('tier_id, quantity')
            .eq('ticket_id', ticketId)
            .eq('status', 'pending')
            .gt('expires_at', getNowIso())
            .order('id')),
        overridesPromise,
        delayHoursPromise
    ]);

    return buildAvailability(ticketId, ticket, soldTickets || [], reservations || [], overrideMap, soldOutDelayHours);
}

const parCle = (lignes, cle) => lignes.reduce((m, l) => m.set(l[cle], [...(m.get(l[cle]) || []), l]), new Map());

/**
 * Tout le catalogue en 6 requêtes groupées (au lieu de 2 à 3 par billet).
 * Les soirées fermées ou passées ne lisent rien : buildAvailability les rend épuisées sans données.
 */
async function listAvailability(supabase) {
    const [{ data: allOverrides, error: prixErreur }, { data: settingData, error: reglageErreur }] = await Promise.all([
        supabase
            .from('ticket_config_overrides')
            .select('ticket_id, tier_id, price_cents, capacity'),
        supabase
            .from('app_settings')
            .select('value')
            .eq('key', 'sold_out_delay_hours')
            .limit(1)
    ]);

    if (prixErreur) throw prixErreur;
    if (reglageErreur) throw reglageErreur;

    const soldOutDelayHours = (settingData && settingData.length > 0)
        ? (parseFloat(settingData[0].value) || 24)
        : 24;

    const overridesByTicket = new Map();
    (allOverrides || []).forEach(o => {
        if (!overridesByTicket.has(o.ticket_id)) {
            overridesByTicket.set(o.ticket_id, new Map());
        }
        overridesByTicket.get(o.ticket_id).set(o.tier_id, o);
    });

    const billets = listTicketDefinitions();
    const ouverts = billets.filter(t => !buildAvailability(t.id, t, [], [], overridesByTicket.get(t.id) || new Map(), soldOutDelayHours).soldOut);
    const parReservations = ouverts.filter(t => t.compteParReservations);
    const parBillets = ouverts.filter(t => !t.compteParReservations);
    const noms = [...new Set(parBillets.map(t => t.name))];

    const [vendus, payees, enAttente] = await Promise.all([
        noms.length
            ? billetsVendus(supabase, { colonnes: 'ticket_tier_id, ticket_id, event_name, event_date', ids: parBillets.map(t => t.id), noms })
            : [],
        parReservations.length
            ? toutesLignes(() => supabase.from('event_ticket_reservations').select('ticket_id, tier_id, quantity')
                .in('ticket_id', parReservations.map(t => t.id)).eq('status', 'paid').order('id'))
            : [],
        ouverts.length
            ? toutesLignes(() => supabase.from('event_ticket_reservations').select('ticket_id, tier_id, quantity')
                .in('ticket_id', ouverts.map(t => t.id)).eq('status', 'pending').gt('expires_at', getNowIso()).order('id'))
            : []
    ]);

    const vendusParId = parCle(vendus.filter(l => l.ticket_id), 'ticket_id');
    const vendusParNom = parCle(vendus.filter(l => !l.ticket_id), 'event_name'); /* anciens billets sans identifiant */
    const payeesParBillet = parCle(payees, 'ticket_id');
    const attenteParBillet = parCle(enAttente, 'ticket_id');
    const estOuvert = new Set(ouverts.map(t => t.id));

    return billets.map(t => {
        if (!estOuvert.has(t.id)) return buildAvailability(t.id, t, [], [], overridesByTicket.get(t.id) || new Map(), soldOutDelayHours);
        const sold = t.compteParReservations
            ? (payeesParBillet.get(t.id) || []).flatMap(x => Array.from({ length: Math.max(0, Number(x.quantity) || 0) }, () => ({ ticket_tier_id: x.tier_id })))
            : [...(vendusParId.get(t.id) || []), ...(vendusParNom.get(t.name) || []).filter(l => memeSoiree(l, t.id))];
        return buildAvailability(t.id, t, sold, attenteParBillet.get(t.id) || [], overridesByTicket.get(t.id) || new Map(), soldOutDelayHours);
    });
}

module.exports = {
    buildAvailability,
    getEventEndDatetime,
    soireeFinie,
    getAvailabilityForTicket,
    listAvailability
};
