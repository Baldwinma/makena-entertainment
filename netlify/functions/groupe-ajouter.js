// Paiement groupé : l'organisateur (part 0) ajoute une personne à son groupe.
// POST { g, t, ami: { nom, email } } : une place de plus au même prix et jusqu'au même délai que le groupe,
// et la nouvelle personne reçoit son lien. Refusé si le groupe est annulé, clos, expiré ou plein, ou s'il n'y a plus de place.
const { chargerBilletsSite } = require('./lib/site-tickets');
const { soireeMail } = require('./lib/soiree-mail');
const { getTicketDefinition, venteFermee } = require('./lib/ticket-catalog');
const { getSupabase } = require('./lib/supabase');
const { getAvailabilityForTicket } = require('./lib/tier-availability');
const { placesParSoiree, soireeManquante } = require('./lib/places-pass');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { getBaseUrl } = require('./lib/url-site');
const { envoyerResend } = require('./lib/echeances');
const mails = require('./lib/emails-site');
const G = require('./lib/groupes');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

exports.envoyer = envoyerResend;

exports.handler = async function (event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    if (tropDEnvois(event, 'groupe-ajouter', 10)) return REPONSE_429;
    let p;
    try { p = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }
    const nom = String((p.ami && p.ami.nom) || '').trim().replace(/\s+/g, ' ');
    const email = String((p.ami && p.ami.email) || '').trim().toLowerCase();
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });
    try {
        const g = await G.lire(supabase, p.g);
        const moi = g && G.JETON.test(String(p.t || '')) ? g.parts.findIndex(x => x.t === p.t) : -1;
        if (moi < 0) return json(404, { error: 'This group link doesn’t work. Ask your friend to send it again.' });
        if (moi !== 0) return json(403, { error: 'Only the person who set up the group can change it.' });
        if (g.annule || g.clos || new Date(g.expire) <= new Date()) return json(409, { error: 'This group can’t take new people anymore.' });
        if (!nom || nom.length > 60) return json(400, { error: 'Enter a first name.' });
        if (G.nomSuspect(nom)) return json(400, { error: 'Use a first name only, without links or symbols.' });
        if (email.length > 254 || !EMAIL.test(email)) return json(400, { error: 'Enter a valid email address.' });
        if (G.actives(g).some(x => x.email === email)) return json(400, { error: 'This person is already in the group.' });
        if (G.actives(g).length >= G.MAX_PERSONNES || g.parts.length >= G.MAX_LIGNES) return json(409, { error: `A group can have up to ${G.MAX_PERSONNES} people.` });

        await chargerBilletsSite();
        const ticket = getTicketDefinition(g.ticketId);
        if (venteFermee(g.ticketId)) return json(409, { error: 'This party is no longer on sale.' });
        const palier = (await getAvailabilityForTicket(supabase, g.ticketId) || { tiers: [] }).tiers.find(x => x.id === g.tierId);
        const plein = x => !x || (Number.isInteger(x.capacity) && x.sold + x.reserved >= x.capacity);
        /* prix fermé par sa date limite : comme pour un achat seul, il ne se vend plus */
        if (palier && palier.termine) return json(409, { error: 'The group’s price has ended. Your friend can book at today’s price.' });
        if (plein(palier)) return json(409, { error: 'No spots left at the group’s price.' });
        if (await soireeManquante(supabase, placesParSoiree([{ ticketId: g.ticketId, quantity: 1 }], { packageEvents: { [g.ticketId]: g.packageEvents || [] } })))
            return json(409, { error: 'One of the parties doesn’t have a spot left.' });

        const k = g.parts.length;
        const maintenant = new Date().toISOString();
        const { error } = await supabase.from('event_ticket_reservations').insert([{
            stripe_session_id: G.resaId(g.id, k), ticket_id: g.ticketId, event_name: ticket ? ticket.name : g.nomSoiree, tier_id: g.tierId, tier_name: g.tierName,
            tier_amount: g.montant, quantity: 1, status: 'pending', expires_at: g.expire, updated_at: maintenant,
        }]);
        if (error) throw new Error('event_ticket_reservations: ' + error.message);
        /* deux ajouts en même temps : place recomptée après l'écriture */
        const apres = (await getAvailabilityForTicket(supabase, g.ticketId) || { tiers: [] }).tiers.find(x => x.id === g.tierId);
        if (apres && Number.isInteger(apres.capacity) && apres.sold + apres.reserved > apres.capacity) {
            await G.liberer(supabase, g, [k]);
            return json(409, { error: 'The last spot was just taken.' });
        }
        const nouveau = { ...g, parts: [...g.parts, { nom, email, t: G.nouveauJeton() }] };
        await G.ecrire(supabase, nouveau);
        await mails.chargerEmails().catch(() => false);
        try { await exports.envoyer({ to: email, ...G.message('groupe_invite', G.valeurs(nouveau, k), G.lienPart(getBaseUrl(event), nouveau, k), '', '', await soireeMail(g.ticketId)), cle: `groupe-${g.id}-${k}` }); }
        catch (e) { console.error('groupe-ajouter: invitation not sent', g.id, k, e && e.message); }
        return json(200, G.vuePublique(nouveau, p.t, await G.statuts(supabase, nouveau)));
    } catch (e) {
        console.error('groupe-ajouter:', e && e.message);
        return json(500, { error: 'We couldn’t update your group. Please try again.' });
    }
};
