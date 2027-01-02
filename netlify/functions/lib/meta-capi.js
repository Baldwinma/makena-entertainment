// API Conversions de Meta : l'achat est envoyé par le serveur quand Stripe le confirme, en plus du pixel du navigateur
// (bloqueurs de pub, iPhone). Même event_id que le pixel (identifiant de la session Stripe) : Meta ne compte l'achat qu'une fois.
// Seulement si le visiteur a accepté le pixel (bandeau cookies), si le pixel est actif dans Admin › Réglages › Meta
// et si un jeton existe (Admin › Réglages › Meta, sinon variable Netlify META_CAPI_TOKEN). Ne lève jamais : une panne de Meta ne touche ni billets ni e-mails.
const { createHash } = require('node:crypto');
const { delai } = require('./delais');
const { lireReglage } = require('./reglages-site');

const VERSION = 'v21.0';
const PIXEL_DEFAUT = '1231363645790523';
const DELAI_MS = 5000;
const COOKIE_FB = /^fb\.\d\.\d{10,16}\.[\w.-]{1,150}$/;
const PIXEL = /^[0-9]{6,20}$/;
const CODE_TEST = /^TEST[0-9A-Za-z]{1,16}$/;

const texte = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);

/** Métadonnées Stripe de la commande : vide sans accord explicite du visiteur. */
function versMeta(meta, headers = {}) {
    if (!meta || meta.accord !== true) return {};
    const h = k => headers[k] || headers[k.toLowerCase()] || '';
    const m = { mk_meta: '1' };
    if (COOKIE_FB.test(String(meta.fbp || ''))) m.mk_fbp = String(meta.fbp);
    if (COOKIE_FB.test(String(meta.fbc || ''))) m.mk_fbc = String(meta.fbc);
    const ip = texte(h('x-nf-client-connection-ip') || String(h('x-forwarded-for')).split(',')[0], 45);
    if (/^[0-9a-fA-F:.]{3,45}$/.test(ip)) m.mk_ip = ip;
    const ua = texte(h('user-agent'), 400);
    if (ua) m.mk_ua = ua;
    const page = texte(String(meta.page || '').split(/[?#]/)[0], 300);
    if (/^https:\/\/[^\s"<>]+$/.test(page)) m.mk_url = page;
    return m;
}

const hacher = v => createHash('sha256').update(v).digest('hex');
const lireCommunDefaut = async () => (await lireReglage('site:page:en:commun')).valeur;
/* jeton saisi dans l'Admin (Réglages › Meta), jamais renvoyé au navigateur */
const lireJetonDefaut = async () => ((await lireReglage('site:secret:meta-capi')).valeur || {}).jeton;

/** Envoie l'achat à Meta. → { envoye: boolean, raison? } */
async function envoyerAchat(session, { env = process.env, f = fetch, lireCommun = lireCommunDefaut, lireJeton = lireJetonDefaut, quantite = 0, ids = [] } = {}) {
    try {
        const m = (session && session.metadata) || {};
        if (m.mk_meta !== '1') return { envoye: false, raison: 'sans accord' };
        let admin = '';
        try { admin = texte(await lireJeton(), 500); } catch (e) { console.error('meta-capi : jeton Admin illisible', e.message); }
        const jeton = admin || texte(env.META_CAPI_TOKEN, 500);
        if (!jeton) return { envoye: false, raison: 'sans jeton' };
        let reglage = null;
        try { reglage = ((await lireCommun()) || {}).meta || null; } catch (e) { console.error('meta-capi : Commun illisible, numéro par défaut', e.message); }
        if (reglage && reglage.actif === false) return { envoye: false, raison: 'pixel coupé' };
        const pixel = reglage && reglage.pixel != null ? String(reglage.pixel) : PIXEL_DEFAUT;
        if (!PIXEL.test(pixel)) return { envoye: false, raison: 'numéro douteux' };

        const email = texte(session.customer_details && session.customer_details.email, 200).toLowerCase();
        const user_data = {};
        if (email) { user_data.em = [hacher(email)]; user_data.external_id = [hacher(email)]; }
        /* iPhone (cookies du pixel courts ou bloqués) : plus d'indices hachés = achat mieux relié à la pub */
        const cd = session.customer_details || {};
        const tel = texte(cd.phone, 40).replace(/\D/g, '').replace(/^00/, '');
        if (tel.length >= 7) user_data.ph = [hacher(tel)];
        const mots = texte(cd.name, 120).toLowerCase().split(/\s+/).filter(Boolean);
        if (mots.length) user_data.fn = [hacher(mots[0])];
        if (mots.length > 1) user_data.ln = [hacher(mots.slice(1).join(' '))];
        const ad = cd.address || {};
        const ville = texte(ad.city, 80).toLowerCase().replace(/\s+/g, '');
        if (ville) user_data.ct = [hacher(ville)];
        const cp = texte(ad.postal_code, 20).toLowerCase().replace(/\s+/g, '');
        if (cp) user_data.zp = [hacher(cp)];
        const pays = texte(ad.country, 2).toLowerCase();
        if (/^[a-z]{2}$/.test(pays)) user_data.country = [hacher(pays)];
        if (m.mk_ip) user_data.client_ip_address = m.mk_ip;
        if (m.mk_ua) user_data.client_user_agent = m.mk_ua;
        if (m.mk_fbp) user_data.fbp = m.mk_fbp;
        if (m.mk_fbc) user_data.fbc = m.mk_fbc;
        const evenement = {
            event_name: 'Purchase',
            event_time: Math.floor(Date.now() / 1000),
            event_id: String(session.id),
            action_source: 'website',
            ...(m.mk_url ? { event_source_url: m.mk_url } : {}),
            user_data,
            custom_data: {
                value: Math.round(Number(session.amount_total) || 0) / 100,
                currency: String(session.currency || 'eur').toUpperCase(),
                num_items: Number(quantite) || 1,
                content_type: 'product',
                content_ids: [...new Set((ids || []).map(String).filter(Boolean))].slice(0, 20),
            },
        };
        const code = reglage && CODE_TEST.test(String(reglage.code_test || '')) ? String(reglage.code_test) : '';
        const corps = { data: [evenement], access_token: jeton, ...(code ? { test_event_code: code } : {}) };
        const r = await f(`https://graph.facebook.com/${VERSION}/${pixel}/events`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: delai(DELAI_MS),
        });
        if (!r.ok) {
            console.error('meta-capi : refus de Meta', r.status, texte(await r.text().catch(() => ''), 300), 'session', session.id);
            return { envoye: false, raison: 'refus ' + r.status };
        }
        return { envoye: true };
    } catch (e) {
        console.error('meta-capi : envoi impossible', e && e.message, 'session', session && session.id);
        return { envoye: false, raison: 'panne' };
    }
}

module.exports = { versMeta, envoyerAchat, PIXEL_DEFAUT };
