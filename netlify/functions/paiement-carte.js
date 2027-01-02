// Lien « Update my card » de l'e-mail de carte refusée (signé, lib/echeances.js) : ouvre une page Stripe qui enregistre
// une nouvelle carte pour le client ; le webhook la garde sur le plan et l'échéance refusée est réessayée.
const { creerStripe } = require('./lib/stripe');
const { lienCarte, lienValide } = require('./lib/echeances');
const { echapper } = require('./lib/html');
const page = require('./lib/page-service');

const PANNE = () => page(503, 'Please try again in a moment', '<p>Your card was not changed.</p>');

async function traiter({ pi, s, carte }, stripe) {
    if (!lienValide(pi, s)) return page(403, 'This link is not valid', '<p>Use the link from the latest MAKENA email about your payment.</p>');
    /* retour de Stripe : le webhook enregistre la carte, l'échéance refusée repart au prochain passage quotidien */
    if (carte === 'ok') return page(200, 'Your new card is saved', '<p>We will use it for your next payment. If a payment was declined, we will try it again within a day and email you the receipt.</p>');
    if (carte === 'non') return page(200, 'Your card was not changed', `<p><a href="${echapper(lienCarte(pi))}">Try again</a></p>`);
    let paiement;
    try { paiement = await stripe.paymentIntents.retrieve(pi); }
    catch (e) {
        if (e && e.statusCode === 404) return page(404, 'Payment plan not found', '<p>Reply to the email you received and we will sort it out.</p>');
        throw e; /* Stripe injoignable : « try again », pas « not found » */
    }
    const etat = paiement.metadata?.fp_etat;
    if (etat !== 'actif') return etat === 'solde' ? page(410, 'You’re all paid up', '<p>There is nothing left to pay. See you soon.</p>') : page(410, 'This payment plan is no longer active', '<p>Reply to the email you received if you think this is a mistake.</p>');
    const retour = lienCarte(pi);
    const session = await stripe.checkout.sessions.create({
        mode: 'setup',
        customer: paiement.customer,
        currency: paiement.currency,
        payment_method_types: ['card'],
        metadata: { fp_parent: pi },
        success_url: `${retour}&card=ok`,
        cancel_url: `${retour}&card=non`
    });
    return { statusCode: 303, headers: { Location: session.url, 'Cache-Control': 'no-store' }, body: '' };
}

exports.traiter = traiter;
exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return page(405, 'Method not allowed', '<p>Please use the link from your email.</p>');
    if (!process.env.STRIPE_SECRET_KEY) return PANNE();
    const q = event.queryStringParameters || {};
    try { return await traiter({ pi: String(q.pi || ''), s: String(q.s || ''), carte: q.card }, creerStripe()); }
    catch (err) { console.error('paiement-carte:', err && err.message); return PANNE(); }
};
