// Lien « Update my card » de l'e-mail de carte refusée (signé, lib/echeances.js) : ouvre une page Stripe qui enregistre
// une nouvelle carte pour le client ; le webhook la garde sur le plan et l'échéance refusée est réessayée.
const { creerStripe } = require('./lib/stripe');
const { getBaseUrl } = require('./lib/url-site');
const { lienValide } = require('./lib/echeances');

const page = (statut, texte) => ({ statusCode: statut, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }, body: texte });

async function traiter({ pi, s }, stripe) {
    if (!lienValide(pi, s)) return page(403, 'This link is not valid.');
    let paiement;
    try { paiement = await stripe.paymentIntents.retrieve(pi); }
    catch { return page(404, 'Payment plan not found.'); }
    const etat = paiement.metadata?.fp_etat;
    if (etat !== 'actif') return page(410, etat === 'solde' ? 'This payment plan is fully paid.' : 'This payment plan is no longer active.');
    const base = (getBaseUrl(null) || 'https://makenaevents.com');
    const session = await stripe.checkout.sessions.create({
        mode: 'setup',
        customer: paiement.customer,
        currency: paiement.currency,
        payment_method_types: ['card'],
        metadata: { fp_parent: pi },
        success_url: `${base}/?card=updated`,
        cancel_url: `${base}/`
    });
    return { statusCode: 303, headers: { Location: session.url, 'Cache-Control': 'no-store' }, body: '' };
}

exports.traiter = traiter;
exports.handler = async function (event) {
    if (event.httpMethod !== 'GET') return page(405, 'Method not allowed');
    if (!process.env.STRIPE_SECRET_KEY) return page(500, 'Server configuration error');
    const q = event.queryStringParameters || {};
    try { return await traiter({ pi: String(q.pi || ''), s: String(q.s || '') }, creerStripe()); }
    catch (err) { console.error('paiement-carte:', err && err.message); return page(503, 'Please try again in a moment.'); }
};
