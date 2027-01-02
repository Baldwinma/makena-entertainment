// Paiement groupé : l'organisateur choisit un billet et donne le prénom et l'e-mail de chaque ami (2 à 10 personnes en tout).
// Une place est bloquée par personne pendant 48 h au prix de la release du moment, et chacun reçoit son propre lien.
// POST { ticketId, packageEvents?: [ids], organisateur: { nom, email }, amis: [{ nom, email }] } → { groupe, lien }
const { chargerBilletsSite } = require('./lib/site-tickets');
const { getTicketDefinition, venteFermee } = require('./lib/ticket-catalog');
const { getSupabase } = require('./lib/supabase');
const { getAvailabilityForTicket, getEventEndDatetime } = require('./lib/tier-availability');
const { choixManquant, placesParSoiree, premiereFin, soireeManquante } = require('./lib/places-pass');
const { nomsSoirees, nomAffiche } = require('./lib/noms-soirees');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { getBaseUrl } = require('./lib/url-site');
const push = require('./lib/push');
const dire = require('./lib/push-messages');
const G = require('./lib/groupes');
const { FORMAT: LIEN_AMI } = require('./lib/invitations');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Personnes validées [{ nom, email }] (organisateur d'abord) ou { erreur }. */
function personnes(payload) {
    const liste = [payload.organisateur, ...(Array.isArray(payload.amis) ? payload.amis : [])].map(p => ({
        nom: String((p && p.nom) || '').trim().replace(/\s+/g, ' '),
        email: String((p && p.email) || '').trim().toLowerCase(),
    }));
    if (liste.length < 2) return { erreur: 'Add at least one friend.' };
    if (liste.length > G.MAX_PERSONNES) return { erreur: `A group can have up to ${G.MAX_PERSONNES} people.` };
    for (const p of liste) {
        if (!p.nom || p.nom.length > 60) return { erreur: 'Enter a first name for each person.' };
        if (G.nomSuspect(p.nom)) return { erreur: 'Use a first name only, without links or symbols.' };
        if (p.email.length > 254 || !EMAIL.test(p.email)) return { erreur: `Enter a valid email for ${p.nom}.` };
    }
    if (new Set(liste.map(p => p.email)).size !== liste.length) return { erreur: 'Each person needs their own email.' };
    return { liste };
}

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    if (tropDEnvois(event, 'groupe', 5)) return REPONSE_429;
    let payload;
    try { payload = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }

    await chargerBilletsSite();
    const ticketId = String(payload.ticketId || '');
    const ticket = getTicketDefinition(ticketId);
    if (!ticket) return json(400, { error: 'Unknown ticket.' });
    if (venteFermee(ticketId)) return json(400, { error: `${ticket.name} is not on sale yet.` });
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    /* « depuis » : groupe pour une autre soirée avec les mêmes personnes (hors retirés) ; seul l'organisateur le peut */
    let src = null;
    if (payload.depuis) {
        src = await G.lire(supabase, payload.depuis.g).catch(() => null);
        const moi = src && G.JETON.test(String(payload.depuis.t || '')) ? src.parts.findIndex(x => x.t === payload.depuis.t) : -1;
        if (moi < 0) return json(404, { error: 'This group link doesn’t work.' });
        if (moi !== 0) return json(403, { error: 'Only the person who set up the group can do this.' });
        const gens = src.parts.filter(x => !x.retire).map(({ nom, email }) => ({ nom, email }));
        payload = { ...payload, organisateur: gens[0], amis: gens.slice(1) };
    }
    const { liste, erreur } = personnes(payload);
    if (erreur) return json(400, { error: erreur });
    const n = liste.length;
    const choix = Array.isArray(payload.packageEvents) ? payload.packageEvents.filter(x => typeof x === 'string' && x).slice(0, 20) : [];

    try {
        const dispo = await getAvailabilityForTicket(supabase, ticketId);
        const palier = dispo && dispo.activeTier;
        if (!palier) return json(409, { error: `${ticket.name} is sold out.` });
        if (palier.remaining !== null && palier.remaining < n) return json(409, { error: 'Not enough spots left at this price. Make the group smaller.' });
        const sansChoix = choixManquant([{ ticketId }], { packageEvents: { [ticketId]: choix } });
        if (sansChoix) return json(400, { error: `Pick your ${sansChoix.nombre} parties first.` });
        const manque = await soireeManquante(supabase, placesParSoiree([{ ticketId, quantity: n }], { packageEvents: { [ticketId]: choix } }));
        if (manque) return json(409, { error: 'One of the parties you picked doesn’t have enough spots left for the group.' });

        const places = dispo.tiers.map(t => t.capacity);
        const refus = await G.refusNouveau(supabase, { ticketId, email: liste[0].email, n, capacite: places.every(Number.isInteger) ? places.reduce((s, c) => s + c, 0) : null });
        if (refus === 'deja') return json(409, { error: 'You already have a group for this party. Open the link we emailed you, or pay your part before you start another group.' });
        if (refus === 'plein') return json(409, { error: 'Too many group spots are on hold for this party right now. Try again later, or book your own ticket.' });

        const maintenant = new Date();
        /* soirée proche : le délai s'arrête avec elle, personne ne paie une soirée finie */
        const fin = premiereFin(ticketId, choix) || getEventEndDatetime(ticket.date, ticket.time, ticket.location); /* pass : sa première soirée */
        if (fin && fin <= maintenant) return json(409, { error: 'This party is over.' });
        const expire = new Date(Math.min(maintenant.getTime() + G.DELAI_H * 3600e3, fin ? fin.getTime() : Infinity)).toISOString();
        const g = {
            id: G.nouvelId(), ticketId, tierId: palier.id, tierName: palier.name, montant: palier.amount, devise: palier.currency || ticket.currency || 'usd',
            nomSoiree: nomAffiche(await nomsSoirees(), ticketId, ticket.name), packageEvents: choix, cree: maintenant.toISOString(), expire,
            parts: liste.map(p => ({ ...p, t: G.nouveauJeton() })), rappel: false, clos: false,
            /* lien d'ami : chaque part payée compte pour lui, comme un achat normal */
            ...(LIEN_AMI.test(String(payload.invit || '')) ? { invit: payload.invit } : src && src.invit ? { invit: src.invit } : {}),
        };
        const lignes = g.parts.map((_, k) => ({
            stripe_session_id: G.resaId(g.id, k), ticket_id: ticketId, event_name: ticket.name, tier_id: palier.id, tier_name: palier.name,
            tier_amount: palier.amount, quantity: 1, status: 'pending', expires_at: expire, updated_at: maintenant.toISOString(),
        }));
        const { error: resaErreur } = await supabase.from('event_ticket_reservations').insert(lignes);
        if (resaErreur) throw new Error('event_ticket_reservations: ' + resaErreur.message);

        const rendre = async () => {
            const { error } = await supabase.from('event_ticket_reservations').update({ expires_at: new Date().toISOString(), updated_at: new Date().toISOString() }).like('stripe_session_id', `grp_${g.id}_%`);
            if (error) console.error('groupe-creer: spots not released', g.id, error.message);
        };
        /* Deux achats en même temps : places recomptées après l'écriture, comme au paiement. */
        const apres = await getAvailabilityForTicket(supabase, ticketId);
        const p2 = apres && apres.tiers.find(t => t.id === palier.id);
        if (p2 && Number.isInteger(p2.capacity) && p2.sold + p2.reserved > p2.capacity) {
            await rendre();
            return json(409, { error: 'The last spots were just taken. Make the group smaller or try again.' });
        }
        try { await G.ecrire(supabase, g); }
        catch (e) { await rendre(); throw e; }
        if (src) await G.relier(supabase, src, g).catch(e => console.error('groupe-creer: crew link not saved', g.id, e && e.message));

        await G.inviter(g, getBaseUrl(event));
        await push.prevenir('groupe', dire.groupe(g.nomSoiree, g.parts.length), { id: g.id, supabase, max: push.MAX_COURT_MS });
        return json(200, { groupe: g.id, lien: `/groupe?g=${g.id}&t=${g.parts[0].t}` });
    } catch (e) {
        console.error('groupe-creer:', e && e.message);
        return json(500, { error: 'We couldn’t save your group. Please try again.' });
    }
};

exports.personnes = personnes;
