const { chargerBilletsSite, chargerFins, oublierCache, CLE_PALIERS, paliersValides, lirePaliers } = require('./lib/site-tickets'); // billets ajoutés dans l'admin du site
const { requireRole } = require('./lib/admin-auth');
const { getSupabase } = require('./lib/supabase');
const dispo = require('./lib/tier-availability');
const { nomsSoirees, nomAffiche } = require('./lib/noms-soirees');
const { listTicketDefinitions, getTicketDefinition, getTicketTiers, tiersDuCode, setPaliersSite } = require('./lib/ticket-catalog');

function json(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

/** Releases d'un billet du code : renommer, retirer, rétablir, ajouter, ordonner. Liste complète dans l'ordre de vente ;
 *  une release ajoutée reçoit plus_N (jamais réutilisé : ses ventes et son prix y restent rattachés). */
async function enregistrerReleases(supabase, { ticketId, releases }, auteur) {
    const code = tiersDuCode(ticketId);
    if (!code) return json(400, { error: 'Only built-in tickets can change their releases here.' });
    if (!Array.isArray(releases) || !releases.length) return json(400, { error: 'Keep at least one release.' });
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', CLE_PALIERS).maybeSingle();
    if (error) { console.error('releases : lecture impossible', error.message); return json(503, { error: 'Could not read the releases. Try again.' }); }
    let valeur = {};
    try { valeur = JSON.parse(data?.value || '{}') || {}; } catch { valeur = {}; }
    if (typeof valeur !== 'object' || Array.isArray(valeur)) valeur = {};
    const compteurs = valeur._compteurs && typeof valeur._compteurs === 'object' ? { ...valeur._compteurs } : {};
    const ajoutsConnus = new Set((Array.isArray(valeur[ticketId]) ? valeur[ticketId] : []).map(p => p && p.id).filter(id => /^plus_/.test(id || '')));
    let n = Number.isInteger(compteurs[ticketId]) ? compteurs[ticketId] : 0;
    const liste = [];
    for (const r of releases) {
        if (!r || typeof r !== 'object') return json(400, { error: 'Invalid release.' });
        const nom = typeof r.nom === 'string' ? r.nom.trim() : '';
        if (r.id && code.some(c => c.id === r.id)) { liste.push({ id: r.id, nom }); continue; }
        if (r.id && !ajoutsConnus.has(r.id)) return json(400, { error: `Unknown release: ${r.id}` });
        const capacite = r.capacite === undefined || r.capacite === '' ? null : r.capacite;
        liste.push({ id: r.id || `plus_${++n}`, nom, montant: r.prix, capacite });
    }
    if (!paliersValides(ticketId, liste)) return json(400, { error: 'Check each release: a name, a price of 0 or more, and whole seats (empty: unlimited).' });
    const pareil = liste.length === code.length && liste.every((p, i) => p.id === code[i].id && p.nom === code[i].name);
    const suivante = { ...valeur, _compteurs: { ...compteurs, [ticketId]: n } };
    if (pareil) delete suivante[ticketId]; else suivante[ticketId] = liste;
    const { error: e2 } = await supabase.from('app_settings').upsert({ key: CLE_PALIERS, value: JSON.stringify(suivante), updated_at: new Date().toISOString(), updated_by: auteur }, { onConflict: 'key' });
    if (e2) { console.error('releases : enregistrement impossible', e2.message); return json(503, { error: 'Could not save the releases. Try again.' }); }
    setPaliersSite(lirePaliers(suivante));
    oublierCache();
    return json(200, { ok: true });
}

/** Ventes par release pour les cartes de l'admin ; si la base ne répond pas, les prix restent servis sans ventes. */
async function avecVentes(supabase, tickets, lecture = dispo.listAvailability(supabase)) {
    let liste;
    try { liste = await lecture; } catch (err) { console.error('billets : ventes non lues', err.message); return tickets; }
    const parBillet = new Map(liste.map(a => [a.ticketId, a]));
    return tickets.map(t => {
        const a = parBillet.get(t.id);
        if (!a) return t;
        const parRelease = new Map(a.tiers.map(x => [x.id, x]));
        return {
            ...t,
            fermee: !!a.fermee,
            enVente: !a.fermee && !a.soldOut,
            tiers: t.tiers.map(x => {
                const v = parRelease.get(x.id);
                return v ? { ...x, vendues: a.fermee ? null : v.sold, active: !!v.active, epuisee: !a.fermee && !!v.soldOut, ...(v.termine ? { terminee: true } : {}) } : x;
            })
        };
    });
}

exports.handler = async function(event) {
    /* dates limites relues à chaque ouverture : l'écran montre tout de suite celle qu'on vient d'enregistrer */
    const finsLues = event.httpMethod === 'GET' ? chargerFins() : null;
    await chargerBilletsSite();
    await finsLues;
    const admin = await requireRole(event, 'billets');
    if (!admin) {
        return json(401, { error: 'Unauthorized' });
    }

    const supabase = getSupabase();
    if (!supabase) {
        return json(500, { error: 'Database not configured.' });
    }

    if (event.httpMethod === 'GET') {
        /* prix modifiés, noms affichés et ventes lus en même temps (l'écran n'attend plus chaque lecture l'une après l'autre) */
        const ventes = dispo.listAvailability(supabase);
        ventes.catch(() => {}); /* lue plus bas par avecVentes, qui signale l'échec */
        const [{ data: overrides, error }, noms] = await Promise.all([
            supabase.from('ticket_config_overrides').select('ticket_id, tier_id, price_cents, capacity, updated_at, updated_by'),
            nomsSoirees() /* nom affiché sur le site (soirée ou pass renommés) ; le catalogue reste la clé */
        ]);

        if (error) {
            console.error('ticket config GET error:', error);
            return json(500, { error: 'Failed to load ticket config.' });
        }

        const overrideMap = new Map();
        (overrides || []).forEach(o => {
            overrideMap.set(`${o.ticket_id}:${o.tier_id}`, o);
        });

        const tickets = listTicketDefinitions().map(ticket => ({
            id: ticket.id,
            name: nomAffiche(noms, ticket.id, ticket.name),
            nomCatalogue: ticket.name,
            date: ticket.date,
            currency: ticket.currency,
            pass: (ticket.includedEventIds || []).length > 0,
            catalogue: !!tiersDuCode(ticket.id),
            retirees: (tiersDuCode(ticket.id) || []).filter(c => !ticket.tiers.some(t => t.id === c.id)).map(c => ({ id: c.id, name: c.name })),
            tiers: getTicketTiers(ticket).map(tier => {
                const key = `${ticket.id}:${tier.id}`;
                const override = overrideMap.get(key);
                return {
                    id: tier.id,
                    name: tier.name,
                    defaultPrice: tier.amount,
                    defaultCapacity: tier.capacity,
                    effectivePrice: override ? override.price_cents : tier.amount,
                    effectiveCapacity: override ? override.capacity : tier.capacity,
                    hasOverride: !!override,
                    updatedAt: override ? override.updated_at : null,
                    updatedBy: override ? override.updated_by : null
                };
            })
        }));

        return json(200, { tickets: await avecVentes(supabase, tickets, ventes) });
    }

    if (event.httpMethod === 'POST') {
        let payload;
        try {
            payload = JSON.parse(event.body || '{}');
        } catch {
            return json(400, { error: 'Invalid request body.' });
        }

        if (payload.action === 'releases') return enregistrerReleases(supabase, payload, admin.username);

        const { ticketId, tierId, priceCents, capacity } = payload;

        if (!ticketId || !tierId) {
            return json(400, { error: 'ticketId and tierId are required.' });
        }

        if (!Number.isInteger(priceCents) || priceCents < 0) {
            return json(400, { error: 'priceCents must be a non-negative integer.' });
        }

        if (capacity !== null && capacity !== undefined) {
            if (!Number.isInteger(capacity) || capacity < 0) {
                return json(400, { error: 'capacity must be a non-negative integer or null.' });
            }
        }

        const ticketDef = getTicketDefinition(ticketId);
        if (!ticketDef) {
            return json(400, { error: `Unknown ticket: ${ticketId}` });
        }

        const tierExists = getTicketTiers(ticketDef).some(t => t.id === tierId);
        if (!tierExists) {
            return json(400, { error: `Unknown tier: ${tierId}` });
        }

        const { error } = await supabase
            .from('ticket_config_overrides')
            .upsert({
                ticket_id: ticketId,
                tier_id: tierId,
                price_cents: priceCents,
                capacity: capacity !== undefined ? capacity : null,
                updated_at: new Date().toISOString(),
                updated_by: admin.username
            }, { onConflict: 'ticket_id,tier_id' });

        if (error) {
            console.error('ticket config POST error:', error);
            return json(500, { error: 'Failed to save config.' });
        }

        return json(200, { ok: true });
    }

    return json(405, { error: 'Method not allowed' });
};
