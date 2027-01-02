// Codes du panier, mêmes règles pour le bouton Apply et pour le paiement :
// code de l'admin ou cadeau FREE (remise calculée ici), code promo Stripe d'un ambassadeur (remise aussi sur les pass),
// code d'un ambassadeur approuvé sans code Stripe (aucune remise, ambassadeur crédité au paiement).
const codesPromo = require('./codes-promo');
const invitations = require('./invitations');
const { estPass } = require('./ticket-catalog');
const { fraisCarte } = require('./paiement-fois');

const REFUS_CODE = {
    inactif: 'This promo code is not valid.',
    expire: 'This promo code has expired.',
    epuise: 'This promo code has been used up.',
    hors_portee: 'This promo code doesn’t apply to the tickets in your cart.',
};
const FORMAT_STRIPE = /^[A-Z0-9_-]{2,30}$/;
const motifExact = code => String(code).replace(/[\\%_]/g, c => '\\' + c);

/** Code promo de l'admin : { promo } à appliquer, { refus } à montrer, ou {} (pas un code de l'admin). */
async function codeAdmin(supabase, code, items) {
    if (!codesPromo.FORMAT.test(code)) return {};
    /* code de l'admin, sinon cadeau du lien d'invitation (FREE-… : une soirée offerte) */
    const def = codesPromo.trouverCode(await codesPromo.lireCodes(supabase), code) || await invitations.trouverCadeau(supabase, code);
    if (!def) return {};
    const lignes = items.map(({ ticketId, tier, quantity }) => ({ id: ticketId, montant: tier.amount * quantity, unite: tier.amount, pass: estPass(ticketId) }));
    const r = codesPromo.appliquerCode(def, lignes, {
        /* dernier jour compris partout : il se termine à minuit chez le client, États-Unis compris, pas à minuit UTC */
        auj: new Date(Date.now() - 12 * 3600e3).toISOString().slice(0, 10),
        destDe: def.portee === 'destinations' ? await codesPromo.destinationsDesBillets(supabase) : {},
        usages: Number.isInteger(def.max) && def.max > 0 ? await codesPromo.compterUsages(supabase, code) : 0,
    });
    return r.erreur ? { refus: REFUS_CODE[r.erreur] } : { promo: { code, remise: r.remise, max: Number.isInteger(def.max) && def.max > 0 ? def.max : 0 } };
}

/** Code promo Stripe actif (ambassadeur), ou null. Panne Stripe → exception. */
async function promoStripe(stripe, code) {
    if (!FORMAT_STRIPE.test(code)) return null;
    const r = await stripe.promotionCodes.list({ code, active: true, limit: 1 });
    const promo = r && r.data && r.data[0];
    return promo && promo.id ? promo : null;
}

/** Ambassadeur approuvé avec ce code (crédité même sans code Stripe). */
async function parrainConnu(supabase, code) {
    if (!FORMAT_STRIPE.test(code)) return false;
    const { data, error } = await supabase.from('ambassador_applications').select('id')
        .eq('status', 'approved').ilike('discount_code', motifExact(code)).maybeSingle();
    if (error) throw new Error(error.message || 'ambassador lookup failed');
    return Boolean(data);
}

/** Remise que Stripe fera avec ce coupon sur toute la commande (billets + frais), en centimes ; null si inutilisable. */
async function remiseCoupon(stripe, promo, totalAvant, devise) {
    let c = promo.coupon && typeof promo.coupon === 'object' ? promo.coupon : null;
    const id = typeof promo.coupon === 'string' ? promo.coupon : promo.promotion && promo.promotion.coupon;
    if (!c && id) c = await stripe.coupons.retrieve(typeof id === 'string' ? id : id.id);
    if (!c || c.valid === false) return null;
    const min = promo.restrictions && promo.restrictions.minimum_amount;
    if (min && totalAvant < min) return null;
    if (c.percent_off) return Math.round(totalAvant * c.percent_off / 100);
    if (c.amount_off && String(c.currency || '').toLowerCase() === devise) return Math.min(totalAvant, c.amount_off);
    return null;
}

/**
 * Vérifie un code pour un panier déjà validé (items : { ticketId, tier: { amount }, quantity }).
 * → { type: 'admin'|'ambassadeur'|'parrain', code, remise, sousTotal, frais, total } ou { refus }.
 * Panne d'un service → exception (à montrer comme « réessayez », jamais comme code faux).
 */
async function verifierCode({ supabase, stripe, code, items, devise }) {
    const c = String(code || '').trim().toUpperCase();
    const sousTotal = items.reduce((t, { tier, quantity }) => t + tier.amount * quantity, 0);
    if (!c) return { refus: REFUS_CODE.inactif };
    const admin = await codeAdmin(supabase, c, items);
    if (admin.refus) return { refus: admin.refus };
    if (admin.promo) {
        const net = sousTotal - admin.promo.remise;
        const frais = net > 0 ? fraisCarte(net) : 0;
        return { type: 'admin', code: c, remise: admin.promo.remise, sousTotal, frais, total: net + frais };
    }
    const frais = fraisCarte(sousTotal);
    const promo = await promoStripe(stripe, c);
    if (promo) {
        const remise = await remiseCoupon(stripe, promo, sousTotal + frais, devise);
        if (remise === null) return { refus: REFUS_CODE.hors_portee };
        return { type: 'ambassadeur', code: c, remise, sousTotal, frais, total: sousTotal + frais - remise };
    }
    if (await parrainConnu(supabase, c)) return { type: 'parrain', code: c, remise: 0, sousTotal, frais, total: sousTotal + frais };
    return { refus: REFUS_CODE.inactif };
}

module.exports = { REFUS_CODE, FORMAT_STRIPE, codeAdmin, promoStripe, parrainConnu, verifierCode };
