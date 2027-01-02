// Panier abandonné : à l'expiration d'une session de paiement de billets (checkout.session.expired), un e-mail de relance
// part une fois (clé anti-doublon Resend), seulement si la personne a coché l'accord e-mails promotionnels dans Stripe,
// a laissé son e-mail et n'a rien payé depuis. Le lien rouvre le panier du site (gardé sur l'appareil) : jamais le lien
// de reprise Stripe, qui créerait un paiement sans réservation des places.
const mails = require('./emails-site');
const { rediger } = require('./annonce-mail');
const { envoyerResend } = require('./echeances');
const { getBaseUrl } = require('./url-site');
const { motifExact } = require('./champs');
const { cle, entetes, lienPied } = require('./desinscription');
const { chargerBilletsSite } = require('./site-tickets');
const { soireeFinie } = require('./tier-availability');

const PREFIXE = 'site:relance-panier:', PAUSE_MS = 7 * 864e5; /* un e-mail par personne et par semaine */
const date = v => { try { return Date.parse(JSON.parse(v).t) || 0; } catch { return 0; } };

/** Vrai si cette session expirée doit donner lieu à une relance (avant la vérification des commandes payées). */
function relancable(s) {
    if (!s || s.mode !== 'payment') return false;
    const m = s.metadata || {};
    if (m.booking_type) return false; /* séjours : relance propre aux voyages */
    return !!(s.consent && s.consent.promotions === 'opt_in' && s.customer_details && s.customer_details.email);
}

/** Lève si Resend refuse (Stripe réessaie ; la clé évite un second e-mail). Rend true si un e-mail est parti. */
async function relancerPanier(supabase, s, envoyer = envoyerResend, maintenant = Date.now()) {
    if (!relancable(s)) return false;
    const email = String(s.customer_details.email).trim().toLowerCase();
    const depuis = new Date((s.created || 0) * 1000).toISOString();
    const { data, error } = await supabase.from('event_orders').select('id').ilike('customer_email', motifExact(email)).eq('payment_status', 'paid').gte('purchased_at', depuis).limit(1);
    if (error) throw new Error('event_orders: ' + error.message);
    if ((data || []).length) return false;
    const desinscrit = cle(email), marque = PREFIXE + desinscrit.split(':').pop(); /* empreinte, jamais l'adresse */
    const notes = await supabase.from('app_settings').select('key, value').in('key', [desinscrit, marque]);
    if (notes.error) throw new Error('app_settings: ' + notes.error.message);
    if ((notes.data || []).some(l => l.key === desinscrit || maintenant - date(l.value) < PAUSE_MS)) return false;
    const places = await supabase.from('event_ticket_reservations').select('ticket_id').eq('stripe_session_id', s.id);
    if (places.error) throw new Error('event_ticket_reservations: ' + places.error.message);
    await chargerBilletsSite();
    if ((places.data || []).length && places.data.every(p => soireeFinie(p.ticket_id, new Date(maintenant)))) return false; /* tout est déjà passé */
    await mails.chargerEmails();
    const m = mails.emails().panier;
    if (m.actif === false) return false; /* coupé dans l'Admin */
    const prenom = String(s.customer_details.name || '').trim().split(/\s+/)[0] || 'there';
    const v = { name: prenom };
    const lien = `${getBaseUrl(null)}/#panier`;
    const { subject, html } = rediger(m, v, { lien, pied: mails.html(m.pied, v, 'color:inherit') + lienPied(email) });
    await envoyer({ to: email, subject, html, cle: `panier-${s.id}`, ...(entetes(email) ? { headers: entetes(email) } : {}) });
    const { error: note } = await supabase.from('app_settings').upsert({ key: marque, value: JSON.stringify({ t: new Date(maintenant).toISOString() }) }, { onConflict: 'key' });
    if (note) console.error('relance-panier: not marked', note.message);
    return true;
}

module.exports = { relancable, relancerPanier };
