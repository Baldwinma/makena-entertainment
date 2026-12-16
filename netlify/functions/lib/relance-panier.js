// Panier abandonné : à l'expiration d'une session de paiement de billets (checkout.session.expired), un e-mail de relance
// part une fois (clé anti-doublon Resend), seulement si la personne a coché l'accord e-mails promotionnels dans Stripe,
// a laissé son e-mail et n'a rien payé depuis. Le lien rouvre le panier du site (gardé sur l'appareil) : jamais le lien
// de reprise Stripe, qui créerait un paiement sans réservation des places.
const mails = require('./emails-site');
const { envoyerResend } = require('./echeances');
const { getBaseUrl } = require('./url-site');

/** Vrai si cette session expirée doit donner lieu à une relance (avant la vérification des commandes payées). */
function relancable(s) {
    if (!s || s.mode !== 'payment') return false;
    const m = s.metadata || {};
    if (m.booking_type) return false; /* séjours : relance propre aux voyages */
    return !!(s.consent && s.consent.promotions === 'opt_in' && s.customer_details && s.customer_details.email);
}

/** Lève si Resend refuse (Stripe réessaie ; la clé évite un second e-mail). Rend true si un e-mail est parti. */
async function relancerPanier(supabase, s, envoyer = envoyerResend) {
    if (!relancable(s)) return false;
    const email = String(s.customer_details.email).trim().toLowerCase();
    const depuis = new Date((s.created || 0) * 1000).toISOString();
    const { data, error } = await supabase.from('event_orders').select('id').eq('customer_email', email).eq('payment_status', 'paid').gte('purchased_at', depuis).limit(1);
    if (error) throw new Error('event_orders: ' + error.message);
    if ((data || []).length) return false;
    await mails.chargerEmails();
    const m = mails.emails().panier;
    const prenom = String(s.customer_details.name || '').trim().split(/\s+/)[0] || 'there';
    const v = { name: prenom };
    const lien = `${getBaseUrl(null)}/#panier`;
    const G = 'color:inherit';
    const html = `
        <div style="font-family:Arial,sans-serif;color:#111827;line-height:1.6;max-width:600px;margin:0 auto">
            <h1 style="margin-bottom:8px">${mails.html(m.titre, v, G)}</h1>
            <p style="margin-top:0">${mails.html(m.intro, v, G)}</p>
            <p style="margin:24px 0"><a href="${mails.echapper(lien)}" style="display:inline-block;padding:14px 22px;border-radius:999px;background:#111827;color:#fff;text-decoration:none;font-weight:700">${mails.html(m.bouton, v, G)}</a></p>
            <p style="font-size:13px;color:#6b7280">${mails.html(m.pied, v, G)}</p>
        </div>`;
    await envoyer({ to: email, subject: mails.texte(m.sujet, v), html, cle: `panier-${s.id}` });
    return true;
}

module.exports = { relancable, relancerPanier };
