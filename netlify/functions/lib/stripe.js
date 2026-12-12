const Stripe = require('stripe');

/** Client Stripe commun : 8 s par appel au lieu de 80 s, et 2 nouvelles tentatives sur erreur réseau. */
function creerStripe(cle = process.env.STRIPE_SECRET_KEY) {
    return new Stripe(cle, { timeout: 8000, maxNetworkRetries: 2 });
}

module.exports = { creerStripe };
