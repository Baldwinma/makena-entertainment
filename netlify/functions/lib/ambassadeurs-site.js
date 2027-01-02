const { delai } = require('./delais');
// Programme ambassadeurs, réglé dans l'admin (Réglages › Ambassadeurs, app_settings « site:ambassadeurs ») :
// remise des codes promo créés à l'approbation et commissions. Valeurs du code par défaut.
const { lireReglage, oublierReglages } = require('./reglages-site');
const mails = require('./emails-site');
const gab = require('./gabarit-mail');

const CLE = 'site:ambassadeurs';
const DEFAUTS_AMBASSADEURS = { pourcentage: 10, coupon: '', commission_scout: 5, commission_elite: 8, seuil_elite: 25 };
const FORMAT_CODE = /^[A-Z0-9_-]{3,30}$/;
/** Remise maximale d'un code ambassadeur : au-delà, une erreur de saisie offrirait presque les billets. */
const REMISE_MAX = 50;

let actuel = DEFAUTS_AMBASSADEURS;
const nombre = (v, d, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : d);

function appliquerAmbassadeurs(r) {
    const v = r && typeof r === 'object' ? r : {};
    const d = DEFAUTS_AMBASSADEURS;
    actuel = {
        pourcentage: nombre(v.pourcentage, d.pourcentage, 1, REMISE_MAX),
        coupon: typeof v.coupon === 'string' ? v.coupon.trim() : '',
        commission_scout: nombre(v.commission_scout, d.commission_scout, 0, 100),
        commission_elite: nombre(v.commission_elite, d.commission_elite, 0, 100),
        seuil_elite: Math.round(nombre(v.seuil_elite, d.seuil_elite, 1, 100000))
    };
}

async function chargerAmbassadeurs(opts) {
    const r = await lireReglage(CLE, opts);
    if (r.neuve) appliquerAmbassadeurs(r.valeur);
    return r.ok;
}
const reglageAmbassadeurs = () => actuel;

/** Code proposé à partir du prénom : ADA + 2 chiffres. */
function codePropose(prenom) {
    const base = String(prenom || 'MAKENA').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12) || 'MAKENA';
    return base + String(10 + Math.floor(Math.random() * 90));
}

/** Coupon Stripe : celui choisi dans les réglages, sinon « makena-ambassador-<pourcentage> », créé s'il manque. */
async function couponStripe(stripe) {
    const { coupon, pourcentage } = actuel;
    if (coupon) return (await stripe.coupons.retrieve(coupon)).id;
    const id = `makena-ambassador-${pourcentage}`;
    try {
        return (await stripe.coupons.retrieve(id)).id;
    } catch (e) {
        if (e.code !== 'resource_missing' && e.statusCode !== 404) throw e;
        return (await stripe.coupons.create({ id, percent_off: pourcentage, duration: 'forever', name: `Makena Ambassador ${pourcentage}%` })).id;
    }
}

const idCoupon = c => (typeof c?.coupon === 'string' ? c.coupon : c?.coupon?.id ?? c?.promotion?.coupon ?? null);

/** Code promo Stripe de cet ambassadeur : réutilisé seulement s'il est actif, sur le coupon des réglages et à lui ;
 *  pris par ailleurs (autre coupon, autre ambassadeur, désactivé) → erreur « code_pris » ; sinon créé. */
async function codePromoStripe(stripe, code, ambassadeurId) {
    const coupon = await couponStripe(stripe);
    const existants = await stripe.promotionCodes.list({ code, limit: 10 });
    const trouve = (existants.data || []).find(c => c.code === code);
    if (trouve) {
        if (trouve.active && idCoupon(trouve) === coupon && String(trouve.metadata?.ambassador_id) === String(ambassadeurId)) return trouve;
        const e = new Error('This discount code already exists in Stripe. Choose another code.');
        e.code = 'code_pris';
        throw e;
    }
    return stripe.promotionCodes.create({ coupon, code, metadata: { ambassador_id: String(ambassadeurId) } });
}

/** Désactive chez Stripe les codes actifs `code` de cet ambassadeur (jamais ceux d'un autre). Rend le nombre désactivé. */
async function desactiverCode(stripe, code, ambassadeurId) {
    if (!code) return 0;
    const existants = await stripe.promotionCodes.list({ code, limit: 10 });
    const siens = (existants.data || []).filter(c => c.code === code && c.active && String(c.metadata?.ambassador_id) === String(ambassadeurId));
    for (const c of siens) await stripe.promotionCodes.update(c.id, { active: false });
    return siens.length;
}

/** Remise écrite dans l'e-mail : celle du coupon choisi dans les réglages (pourcentage ou montant), sinon le pourcentage réglé. */
async function remiseReelle(stripe) {
    if (!actuel.coupon) return `${actuel.pourcentage}%`;
    const c = await stripe.coupons.retrieve(actuel.coupon);
    if (c.percent_off) return `${c.percent_off}%`;
    return new Intl.NumberFormat('en', { style: 'currency', currency: String(c.currency || 'eur').toUpperCase(), minimumFractionDigits: c.amount_off % 100 ? 2 : 0 }).format((c.amount_off || 0) / 100);
}

/** E-mail de bienvenue (Réglages › E-mails › Ambassadeur approuvé). Lève si Resend refuse. */
async function envoyerBienvenue({ email, prenom, code, remise = `${actuel.pourcentage}%` }) {
    if (!process.env.RESEND_API_KEY || !process.env.TICKET_FROM_EMAIL) return false;
    await mails.chargerEmails();
    /* « {percent}% off » du modèle : une remise en montant (€10) n'a pas de % */
    const m = Object.fromEntries(Object.entries(mails.emails().ambassadeur).map(([c, t]) => [c, typeof t === 'string' ? t.replaceAll('{percent}%', '{percent}') : t]));
    const entier = Object.values(mails.emails().ambassadeur).some(t => typeof t === 'string' && t.includes('{percent}%'));
    const v = { name: prenom || 'there', code, percent: entier ? remise : remise.replace('%', '') };
    const G = 'color:inherit';
    const html = gab.page({ titre: mails.html(m.titre, v, G), rangees: [
        gab.texte(mails.html(m.intro, v, G)),
        gab.blocCode(mails.html(m.code_titre, v, G), code),
    ], pied: mails.html(m.fin, v, G) });
    const r = await fetch('https://api.resend.com/emails', {
        signal: delai(),
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.TICKET_FROM_EMAIL, to: email, subject: mails.texte(m.sujet, v), html })
    });
    if (!r.ok) throw new Error('Resend ' + r.status);
    return true;
}

function oublierAmbassadeurs() { oublierReglages(CLE); appliquerAmbassadeurs(null); }

module.exports = { CLE, DEFAUTS_AMBASSADEURS, FORMAT_CODE, REMISE_MAX, desactiverCode, remiseReelle, appliquerAmbassadeurs, chargerAmbassadeurs, reglageAmbassadeurs, codePropose, codePromoStripe, envoyerBienvenue, oublierAmbassadeurs };
