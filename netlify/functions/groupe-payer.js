// Paiement groupé : une personne paie sa part (1 billet au prix figé du groupe, frais de carte en plus) sur Stripe.
// POST { g, t } → { url } (page de paiement Stripe). La place reste celle bloquée à la création du groupe :
// aucune nouvelle réservation, le webhook la passe à « paid » (metadata.groupe_resa).
const { chargerBilletsSite } = require('./lib/site-tickets');
const { creerStripe } = require('./lib/stripe');
const { getTicketDefinition, venteFermee } = require('./lib/ticket-catalog');
const { getSupabase } = require('./lib/supabase');
const { premiereFin } = require('./lib/places-pass');
const { fraisCarte } = require('./lib/paiement-fois');
const { metaPacks } = require('./create-checkout-session');
const { tropDEnvois, REPONSE_429 } = require('./lib/limite');
const { getBaseUrl } = require('./lib/url-site');
const G = require('./lib/groupes');
const metaCapi = require('./lib/meta-capi');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const CLE_SESSION = G.cleSession;

async function repondre(event) {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    if (tropDEnvois(event, 'groupe-payer', 20)) return REPONSE_429;
    if (!process.env.STRIPE_SECRET_KEY) return json(500, { error: 'Payments are not configured.' });
    let p;
    try { p = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid request body.' }); }
    const supabase = getSupabase();
    if (!supabase) return json(500, { error: 'Database not configured.' });

    try {
        const g = await G.lire(supabase, p.g);
        const k = g && G.JETON.test(String(p.t || '')) ? g.parts.findIndex(x => x.t === p.t) : -1;
        if (k < 0) return json(404, { error: 'This group link doesn’t work. Ask your friend to send it again.' });
        const etat = (await G.statuts(supabase, g))[k];
        if (etat === 'paid') return json(409, { error: 'This spot is already paid.' });
        if (etat === 'libre') return json(410, { error: 'Time’s up: this spot went back on sale.' });

        await chargerBilletsSite();
        const ticket = getTicketDefinition(g.ticketId);
        if (!ticket || venteFermee(g.ticketId)) return json(410, { error: 'This ticket is no longer on sale.' });
        /* pass dont la première soirée est finie : plus vendu à la caisse, plus payable ici non plus */
        const fin = premiereFin(g.ticketId, g.packageEvents);
        if (fin && fin <= new Date()) return json(410, { error: 'One of the parties in this pass is over, so it can’t be paid anymore.' });
        if (!(await prendreVerrou(supabase, g.id, k))) return json(409, { error: 'Your payment page is already opening. Try again in a moment.' });
        try { return await ouvrir(event, supabase, g, k, ticket, p.meta, p.retour === g.parts[0].t ? p.retour : g.parts[k].t); }
        finally { await rendreVerrou(supabase, g.id, k); }
    } catch (e) {
        console.error('groupe-payer:', e && e.message);
        return json(500, { error: 'We couldn’t open the payment page. Please try again.' });
    }
}

/* une panne ici empêche de payer : le propriétaire est prévenu (surveillance) */
exports.handler = require('./lib/incidents').suivre('caisse', repondre);

/* Une seule ouverture de paiement à la fois par part (double clic, ou l'organisateur et l'ami en même temps) :
   sans ce verrou, deux sessions Stripe pourraient être payées pour une seule place. Un verrou de plus d'une minute est oublié. */
const VERROU = (id, k) => `site:groupe-verrou:${id}_${k}`;
const VERROU_MS = 60e3;
async function prendreVerrou(supabase, id, k) {
    const maintenant = new Date();
    const { error } = await supabase.from('app_settings').insert({ key: VERROU(id, k), value: maintenant.toISOString() });
    if (!error) return true;
    if (error.code !== '23505' && !/duplicate/i.test(error.message || '')) throw new Error('app_settings: ' + error.message);
    const { data, error: lecture } = await supabase.from('app_settings').select('value').eq('key', VERROU(id, k)).maybeSingle();
    if (lecture) throw new Error('app_settings: ' + lecture.message);
    const depuis = data ? maintenant - Date.parse(data.value) : Infinity;
    if (depuis < VERROU_MS) return false;
    const { error: reprise } = await supabase.from('app_settings').update({ value: maintenant.toISOString() }).eq('key', VERROU(id, k)).eq('value', data ? data.value : '');
    if (reprise) throw new Error('app_settings: ' + reprise.message);
    return true;
}
async function rendreVerrou(supabase, id, k) {
    const { error } = await supabase.from('app_settings').delete().eq('key', VERROU(id, k));
    if (error) console.error('groupe-payer: lock not released', id, k, error.message);
}

/* retour : lien de la personne qui paie (l'organisateur peut payer la part d'un ami et garde sa propre page) */
async function ouvrir(event, supabase, g, k, ticket, accordMeta, retour) {
        const stripe = creerStripe();

        /* Une session encore ouverte pour cette part est fermée ; déjà payée → on attend la confirmation de Stripe. */
        const { data: avant, error: lectureErreur } = await supabase.from('app_settings').select('value').eq('key', CLE_SESSION(g.id, k)).maybeSingle();
        if (lectureErreur) throw new Error('app_settings: ' + lectureErreur.message);
        if (avant && avant.value) {
            const s = await stripe.checkout.sessions.retrieve(avant.value);
            if (s && (s.status === 'complete' || s.payment_status === 'paid')) return json(409, { error: 'This spot is already paid.' });
            if (s && s.status === 'open') await stripe.checkout.sessions.expire(s.id);
        }

        const meta = { cart: 'true', quantity: '1', groupe: g.id, groupe_resa: G.resaId(g.id, k), ...(g.invit ? { invit: g.invit } : {}) };
        /* pixel Meta accepté par cet ami : l'achat de sa part partira aussi par le serveur (API Conversions) */
        Object.assign(meta, metaCapi.versMeta(accordMeta, event.headers || {}));
        if (g.packageEvents && g.packageEvents.length) Object.assign(meta, metaPacks({ [g.ticketId]: g.packageEvents }).meta || {});
        const base = getBaseUrl(event);
        const fin = Math.floor(Date.now() / 1000) + 31 * 60;
        const session = await stripe.checkout.sessions.create({
            mode: 'payment',
            customer_email: g.parts[k].email,
            line_items: [
                { price_data: { currency: g.devise, unit_amount: g.montant, product_data: { name: g.nomSoiree, description: `${ticket.description || g.nomSoiree} - ${g.tierName}`,
                    metadata: { ticket_id: g.ticketId, tier_id: g.tierId, tier_name: g.tierName, tier_amount: String(g.montant) } } }, quantity: 1 },
                { price_data: { currency: g.devise, unit_amount: fraisCarte(g.montant), product_data: { name: 'Processing fee', description: 'Card processing fee' } }, quantity: 1 },
            ],
            billing_address_collection: 'auto',
            success_url: `${base}/checkout-success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${base}/groupe?g=${g.id}&t=${retour}`,
            expires_at: fin,
            metadata: meta,
        });

        /* Paiement commencé juste avant le délai : la place reste bloquée tant que la page Stripe est ouverte. */
        const finIso = new Date(fin * 1000).toISOString();
        if (finIso > g.expire) {
            const { error } = await supabase.from('event_ticket_reservations').update({ expires_at: finIso, updated_at: new Date().toISOString() }).eq('stripe_session_id', G.resaId(g.id, k)).eq('status', 'pending').gt('expires_at', new Date().toISOString());
            if (error) throw new Error('event_ticket_reservations: ' + error.message);
        }
        const { error: ecriture } = await supabase.from('app_settings').upsert({ key: CLE_SESSION(g.id, k), value: session.id }, { onConflict: 'key' });
        if (ecriture) console.error('groupe-payer: session not remembered', g.id, k, ecriture.message);
        /* place retirée pendant l'ouverture : la page de paiement ne reste pas ouverte */
        if ((await G.statuts(supabase, g))[k] === 'libre') { await stripe.checkout.sessions.expire(session.id); return json(410, { error: 'Time’s up: this spot went back on sale.' }); }
        return json(200, { url: session.url });
}
