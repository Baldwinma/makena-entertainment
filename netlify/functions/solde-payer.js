// « Pay my balance », ouvert depuis l'e-mail de rappel du solde. GET : ce qui reste à payer et un bouton (les antivirus pré-ouvrent les liens :
// rien n'est créé). POST : session Stripe, puis redirection. Lien signé par réservation ; jamais deux paiements ouverts à la fois.
const { creerStripe } = require('./lib/stripe');
const { getSupabase } = require('./lib/supabase');
const { getBaseUrl } = require('./lib/url-site');
const { chargerSejours, sejourTermine } = require('./lib/trips');
const { restant, du, configDe, lienValide, dejaOuverte, creerSession } = require('./lib/solde-sejour');
const { echapper } = require('./lib/html');
const page = require('./lib/page-service');

const dollars = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
const PANNE = () => page(503, 'Payment is unavailable right now', '<p>Nothing was charged. Please try again in a few minutes.</p>');

async function traiter(event, { env = process.env, getSupabase: base = getSupabase, stripe = null, charger = chargerSejours, maintenant = Date.now() } = {}) {
    if (!['GET', 'POST'].includes(event.httpMethod)) return page(405, 'Method not allowed', '<p>Please use the link from your email.</p>');
    const q = event.queryStringParameters || {}, ref = String(q.ref || '').trim().toUpperCase();
    if (!lienValide(ref, q.s, env)) return page(400, 'This link is not valid', '<p>Use the link from the latest MAKENA email about your trip.</p>');
    const supabase = base();
    if (!supabase || !env.STRIPE_SECRET_KEY) return PANNE();
    try {
        const { data: b, error } = await supabase.from('trip_bookings').select('*').eq('booking_ref', ref).maybeSingle();
        if (error) throw new Error(error.message);
        if (await charger() === false) return PANNE(); /* séjours jamais lus : on ne sait pas s'il est fini */
        if (!b) return page(404, 'Booking not found', '<p>Reply to the email you received and we will sort it out.</p>');
        if (!du(b)) return page(200, b.payment_status === 'paid' ? 'You’re all paid up' : 'This booking is not active', b.payment_status === 'paid' ? '<p>There is nothing left to pay for this trip. See you soon.</p>' : '<p>Reply to the email you received if you think this is a mistake.</p>');
        const sejour = configDe(b), montant = restant(b);
        if (sejourTermine(sejour, maintenant)) return page(410, 'This trip is over', '<p>There is nothing to pay here anymore.</p>');
        if (event.httpMethod === 'GET') return page(200, `Your balance: ${dollars(montant)}`, `<p><b>${echapper(sejour?.nom || '')}</b><br>Booking ${echapper(b.booking_ref)}</p><form method="post"><button type="submit">Pay ${dollars(montant)}</button></form>`);
        const client = stripe || creerStripe(env.STRIPE_SECRET_KEY), ouverte = await dejaOuverte(client, b, montant);
        if (ouverte === 'paye') return page(200, 'We got your payment', '<p>It is being confirmed right now. Your confirmation email is on its way.</p>');
        const s = ouverte || await creerSession({ stripe: client, supabase, booking: b, montant, base: getBaseUrl(event, env) });
        return { statusCode: 303, headers: { Location: s.url, 'Cache-Control': 'no-store' }, body: '' };
    } catch (e) {
        console.error('solde-payer:', e && e.message);
        return PANNE();
    }
}
exports.traiter = traiter;
exports.handler = event => traiter(event);
