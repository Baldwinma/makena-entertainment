// « Pay my balance », ouvert depuis l'e-mail de rappel du solde. GET : ce qui reste à payer et un bouton (les antivirus pré-ouvrent les liens :
// rien n'est créé). POST : session Stripe, puis redirection. Lien signé par réservation ; jamais deux paiements ouverts à la fois.
const { creerStripe } = require('./lib/stripe');
const { getSupabase } = require('./lib/supabase');
const { getBaseUrl } = require('./lib/url-site');
const { chargerSejours, sejourTermine } = require('./lib/trips');
const { restant, du, configDe, lienValide, creerSession } = require('./lib/solde-sejour');
const { echapper } = require('./lib/html');

const ENTETES = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'" };
const CSS = 'body{font:17px/1.5 system-ui,sans-serif;margin:0;padding:24px;background:#0C0A08;color:#F7F1E8}main{max-width:420px;margin:10vh auto 0}h1{font-size:1.6rem;line-height:1.15;margin:0 0 12px}'
    + 'p{margin:0 0 20px;color:#D5C8B8}b{color:#F7F1E8}button{font:inherit;font-weight:700;width:100%;min-height:56px;padding:14px 22px;border:0;border-radius:999px;background:#FF7A3D;color:#1A1410;cursor:pointer}a{color:#2FD0E3}';
const page = (statusCode, titre, corps) => ({ statusCode, headers: ENTETES, body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${echapper(titre)}</title><style>${CSS}</style></head><body><main><h1>${echapper(titre)}</h1>${corps}</main></body></html>` });
const dollars = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
const PANNE = () => page(503, 'Payment is unavailable right now', '<p>Nothing was charged. Please try again in a few minutes.</p>');

/** Session déjà ouverte pour cette réservation : la même somme est reprise, une autre est fermée. 'paye' : payée, pas encore comptée. */
async function dejaOuverte(stripe, b, montant) {
    if (!b.balance_stripe_session_id) return null;
    const s = await stripe.checkout.sessions.retrieve(b.balance_stripe_session_id).catch(e => { if (e && e.statusCode === 404) return null; throw e; });
    if (!s) return null;
    if (s.status === 'complete') return s.payment_status === 'paid' && !String(b.balance_stripe_payment_intent_id || '').split(',').includes(String(s.payment_intent?.id || s.payment_intent || '')) ? 'paye' : null;
    if (s.status !== 'open') return null;
    if (s.amount_total === montant && s.url) return s;
    await stripe.checkout.sessions.expire(s.id); /* refusé si le client vient de payer : l'erreur arrête tout, aucun second paiement */
    return null;
}

async function traiter(event, { env = process.env, getSupabase: base = getSupabase, stripe = null, charger = chargerSejours, maintenant = Date.now() } = {}) {
    if (!['GET', 'POST'].includes(event.httpMethod)) return page(405, 'Method not allowed', '<p>Please use the link from your email.</p>');
    const q = event.queryStringParameters || {}, ref = String(q.ref || '').trim().toUpperCase();
    if (!lienValide(ref, q.s, env)) return page(400, 'This link is not valid', '<p>Use the link from the latest MAKENA email about your trip.</p>');
    const supabase = base();
    if (!supabase || !env.STRIPE_SECRET_KEY) return PANNE();
    try {
        const { data: b, error } = await supabase.from('trip_bookings').select('*').eq('booking_ref', ref).maybeSingle();
        if (error) throw new Error(error.message);
        await charger();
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
