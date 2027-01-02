// Fonction planifiée (netlify.toml, toutes les 15 minutes) : vérifie que les pages s'ouvrent, que chaque paiement Stripe a sa commande
// et que chaque billet est parti. Une panne = un e-mail au propriétaire (puis un par jour tant qu'elle dure), jamais de donnée de client.
// Interrupteur et adresse : Admin › Réglages › Règles › Qui reçoit quoi.
const { getSupabase } = require('./lib/supabase');
const { creerStripe } = require('./lib/stripe');
const { getBaseUrl } = require('./lib/url-site');
const { delai } = require('./lib/delais');
const { envoyerResend } = require('./lib/echeances');
const mails = require('./lib/emails-site');
const gab = require('./lib/gabarit-mail');
const { parPaquets } = require('./lib/commande-multiple');
const incidents = require('./lib/incidents');
const push = require('./lib/push');
const dire = require('./lib/push-messages');

const MIN = 6e4, JOUR = 1440 * MIN;
const MENAGE_H = 3;
const PAGE_MAX_MS = 9000, PAUSE_MS = 2500, PAGES_MAX = 12;
const BILLETTERIE = '/.netlify/functions/ticket-availability';
const PAIEMENT_DE = 6 * 60 * MIN, PAIEMENT_A = 50 * MIN; /* une session reste ouverte 31 min, puis Stripe prévient le site */
const BILLET_DE = 2 * JOUR, BILLET_A = 30 * MIN;
const CONFIRMER = { stripe: 2 }; /* service extérieur : deux passages ratés avant d'en parler */

const attendre = ms => new Promise(r => setTimeout(r, ms));
const montant = s => `${(Number(s.amount_total || 0) / 100).toFixed(2)} ${String(s.currency || '').toUpperCase()}`;

/** Accueil, destinations et séjours publiés, et la liste des billets en vente. */
async function cheminsDuSite() {
    const { lireTexte } = require('./lib/noms-soirees');
    const { lireIndex } = await import('./lib/site/contenu.mjs');
    const pages = (await lireIndex(lireTexte)).filter(p => ['accueil', 'festival', 'voyage'].includes(p.modele) && p.statut === 'publie' && String(p.chemin || '').startsWith('/')).map(p => p.chemin);
    return [...new Set(['/', BILLETTERIE, ...pages])].slice(0, PAGES_MAX);
}
async function lirePageSite(url) {
    const r = await fetch(url, { headers: { 'user-agent': 'makena-surveillance-bot' }, signal: delai(PAGE_MAX_MS) });
    return { status: r.status, html: await r.text() };
}
const bilanPage = async (lire, base, chemin) => {
    try {
        const r = await lire(base + chemin);
        if (r.status !== 200) return `${chemin} (erreur ${r.status})`;
        return chemin.startsWith('/.netlify/') || /<main[\s>]/.test(r.html) ? '' : `${chemin} (page vide)`;
    } catch { return `${chemin} (pas de réponse)`; }
};
async function pagesCassees({ lirePage, chemins, pause }, base) {
    const lire = async l => (await Promise.all(l.map(async c => [c, await bilanPage(lirePage, base, c)]))).filter(([, m]) => m);
    const une = await lire(await chemins());
    if (!une.length) return [];
    await pause(PAUSE_MS); /* un raté passager n'est pas une panne */
    return (await lire(une.map(([c]) => c))).map(([, m]) => m);
}

/** Paiements réussis de ce site, chez Stripe, sans commande ni réservation payée dans la base. */
async function paiementsPerdus(supabase, liste, base, maintenant) {
    const ici = s => String(s.return_url || s.success_url || '').startsWith(base + '/');
    const payes = liste.filter(s => s.mode !== 'setup' && ['paid', 'no_payment_required'].includes(s.payment_status) && ici(s) && maintenant - s.created * 1000 >= PAIEMENT_A);
    const lus = (table, champs, cle, ids) => parPaquets(ids, async lot => {
        const { data, error } = await supabase.from(table).select(champs).in(cle, lot);
        if (error) throw new Error(`${table}: ${error.message}`);
        return data || [];
    });
    const sejour = s => ['trip', 'trip_balance'].includes(s.metadata?.booking_type);
    const [commandes, resas] = await Promise.all([
        lus('event_orders', 'stripe_session_id', 'stripe_session_id', payes.filter(s => !sejour(s)).map(s => s.id)),
        lus('trip_bookings', 'id, payment_status, balance_stripe_payment_intent_id', 'id', [...new Set(payes.filter(sejour).map(s => s.metadata.booking_id).filter(Boolean))])
    ]);
    const connues = new Set(commandes.map(c => c.stripe_session_id)), parId = new Map(resas.map(x => [String(x.id), x]));
    const rangee = s => {
        if (!sejour(s)) return connues.has(s.id);
        const x = parId.get(String(s.metadata.booking_id)), pi = typeof s.payment_intent === 'object' ? s.payment_intent?.id : s.payment_intent;
        return Boolean(x) && (s.metadata.booking_type === 'trip' ? x.payment_status !== 'pending' : String(x.balance_stripe_payment_intent_id || '').split(',').includes(pi));
    };
    return payes.filter(s => !rangee(s)).map(s => `${s.id} (${montant(s)})`);
}
const sessionsStripe = async (env, maintenant) => {
    if (!env.STRIPE_SECRET_KEY) return [];
    return creerStripe(env.STRIPE_SECRET_KEY).checkout.sessions.list({ limit: 100, status: 'complete', created: { gte: Math.floor((maintenant - PAIEMENT_DE) / 1000) } }).autoPagingToArray({ limit: 1000 });
};

async function billetsRestes(supabase, maintenant) {
    const { data, error } = await supabase.from('event_orders').select('id, purchased_at, ticket_email_sent_at').is('ticket_email_sent_at', null)
        .gte('purchased_at', new Date(maintenant - BILLET_DE).toISOString()).lt('purchased_at', new Date(maintenant - BILLET_A).toISOString());
    if (error) throw new Error('event_orders: ' + error.message);
    return data?.length ? [`${data.length} commande${data.length > 1 ? 's' : ''} sans e-mail de billet`] : [];
}

const DIRE = {
    page: ['Une page du site ne s’ouvre plus', 'Ouvrez-la pour vérifier. Si elle reste cassée : Netlify, Deploys, puis remettez la version d’avant.'],
    paiement: ['Un client a payé, sa commande manque', 'Cherchez ce numéro dans Stripe. Dans Stripe, Développeurs, Webhooks : renvoyez l’événement, ou remboursez le client.'],
    billet: ['Un billet n’est pas parti par e-mail', 'Le client peut le retrouver seul sur la page Find my tickets. Regardez aussi Resend : limite d’envoi ou clé.'],
    caisse: ['Des clients n’arrivent pas à payer', 'Essayez d’ouvrir un paiement sur le site. Si ça bloque, regardez si Stripe a une panne : status.stripe.com.'],
    sejour: ['Une confirmation de séjour n’est pas partie', 'Le paiement est bien noté. Ouvrez Admin, Ventes, Voyages, cherchez la référence, puis « Renvoyer la confirmation ».'],
    stripe: ['Stripe ne répond pas au site', 'Les paiements sont peut-être coupés. Regardez status.stripe.com, puis la clé Stripe dans Netlify.'],
    annonce: ['Une annonce programmée n’est pas partie', 'Ouvrez Admin, Ventes, Clients, « Écrire une annonce » : la raison est écrite à côté. Vous pouvez la refaire partir.'],
    base: ['La base de données ne répond pas', 'Le site ne peut plus lire ni enregistrer. Regardez Supabase : projet en pause ou en panne.']
};
const heure = iso => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
function bloc(p) {
    const [titre, conseil] = DIRE[p.type] || [p.type, ''], x = mails.echapper;
    const quand = p.depuis ? `<br>Depuis le ${x(heure(p.depuis))}${p.type === 'caisse' && p.n > 1 ? `, ${p.n} fois` : ''}.` : '';
    return gab.texte(`<strong>${x(titre)}</strong>${quand}${(p.detail || []).map(d => '<br>' + x(d)).join('')}`) + gab.petit(x(conseil));
}
function rediger(problemes, base) {
    const premier = (DIRE[problemes[0].type] || [problemes[0].type])[0];
    return { subject: `Makena : ${premier}${problemes.length > 1 ? ` (+${problemes.length - 1})` : ''}`,
        html: gab.page({ titre: 'Le site a besoin de vous', rangees: [...problemes.map(bloc), gab.rangee(gab.bouton(base + '/admin#/reglages', 'Ouvrir l’Admin'))], pied: 'Alerte automatique du site. Réglage : Admin, Réglages, Règles, Qui reçoit quoi.' }) };
}
const redigerFin = base => ({ subject: 'Makena : c’est réglé, les pages s’ouvrent', html: gab.page({ titre: 'C’est réglé', rangees: [gab.texte('Toutes les pages vérifiées s’ouvrent de nouveau. Rien à faire.')], pied: mails.echapper(base) }) });

async function surveiller(supabase, o = {}) {
    const { env, maintenant, charger, lirePage, chemins, sessions, envoyer, pause } = { env: process.env, maintenant: new Date(), charger: () => mails.chargerEmails(), lirePage: lirePageSite, chemins: cheminsDuSite,
        sessions: () => sessionsStripe(o.env || process.env, o.maintenant || new Date()), envoyer: envoyerResend, pause: attendre, ...o };
    const base = getBaseUrl(null, env);
    await charger();
    const reglage = mails.emails().surveillance, qui = mails.destinataires('problemes'), a = qui.length === 1 ? qui[0] : qui;
    let avant;
    try { avant = await incidents.etat(supabase); } catch {
        await pause(PAUSE_MS);
        try { avant = await incidents.etat(supabase); } catch (e) {
            console.error('surveillance: database unavailable:', e.message);
            /* rien ne peut être noté : texte et clé fixes, Resend n'en envoie qu'un par jour */
            await envoyer({ to: a, ...rediger([{ type: 'base' }], base), cle: 'incident-base-' + maintenant.toISOString().slice(0, 10) });
            return { base: false };
        }
    }
    const [pages, stripe, billets] = await Promise.allSettled([pagesCassees({ lirePage, chemins, pause }, base), sessions(), billetsRestes(supabase, maintenant)]);
    const perdus = stripe.status === 'fulfilled' ? await paiementsPerdus(supabase, stripe.value, base, maintenant).then(value => ({ status: 'fulfilled', value }), reason => ({ status: 'rejected', reason })) : { status: 'ignore' };
    const constats = { page: pages, paiement: perdus, billet: billets, stripe: stripe.status === 'fulfilled' ? { status: 'fulfilled', value: [] } : { status: 'fulfilled', value: ['Pas de réponse'] } };
    const reparees = [];
    for (const [type, c] of Object.entries(constats)) {
        if (c.status === 'rejected') console.error('surveillance: check failed:', type, c.reason && c.reason.message);
        if (c.status !== 'fulfilled') continue; /* contrôle impossible : l'état connu reste */
        const connu = avant.problemes.find(p => p.type === type);
        if (c.value.length) await incidents.noter(supabase, type, c.value, maintenant);
        else if (connu) { await incidents.clore(supabase, type); if (type === 'page' && connu.envoye) reparees.push(connu); }
    }
    /* caisse : notée par les fonctions de paiement, close après un jour sans nouvelle erreur */
    const caisse = avant.problemes.find(p => p.type === 'caisse');
    if (caisse && maintenant - Date.parse(caisse.dernier) > JOUR) await incidents.clore(supabase, 'caisse');
    const sejour = avant.problemes.find(p => p.type === 'sejour');
    if (sejour && sejour.envoye && maintenant - Date.parse(sejour.dernier) > JOUR) await incidents.clore(supabase, 'sejour');
    const annonce = avant.problemes.find(p => p.type === 'annonce');
    if (annonce && annonce.envoye && maintenant - Date.parse(annonce.dernier) > JOUR) await incidents.clore(supabase, 'annonce');
    await incidents.passage(supabase, maintenant);

    const { problemes } = await incidents.etat(supabase);
    /* un autre paiement perdu pendant le silence d'un jour : dit tout de suite, il sort vite de la fenêtre contrôlée */
    const autre = p => p.type === 'paiement' && Array.isArray(p.dits) && (p.detail || []).some(d => !p.dits.includes(d));
    const aDire = problemes.filter(p => p.n >= (CONFIRMER[p.type] || 1) && (!p.envoye || autre(p) || (maintenant - Date.parse(p.envoye) > JOUR && p.dernier > p.envoye)));
    const r = { problemes: problemes.length, dits: 0 };
    /* notifications push : après l'e-mail, même s'il est coupé ; une fois par panne */
    const pousser = async () => {
        await Promise.all(problemes.filter(x => x.n >= (CONFIRMER[x.type] || 1)).map(p => push.prevenir('probleme', dire.probleme(p.type), { id: `${p.type}:${p.depuis}`, supabase, max: push.MAX_COURT_MS })));
        if (maintenant.getUTCHours() === MENAGE_H && maintenant.getUTCMinutes() < 15) await push.menage(supabase, maintenant).catch(e => console.error('surveillance: push marks not cleaned:', e && e.message));
        return r;
    };
    if (reglage.actif === false) return pousser();
    try {
        if (aDire.length) {
            await envoyer({ to: a, ...rediger(aDire, base), cle: `incident-${maintenant.toISOString().slice(0, 16)}` });
            for (const p of aDire) await incidents.dite(supabase, p, maintenant);
            r.dits = aDire.length;
        }
        if (reparees.length) await envoyer({ to: a, ...redigerFin(base), cle: `incident-fin-${reparees[0].depuis}` });
    } catch (e) { console.error('surveillance: alert not sent:', e && e.message); }
    return pousser();
}

exports.handler = async function () {
    const supabase = getSupabase();
    if (!supabase) { console.error('surveillance: Supabase not configured'); return { statusCode: 500, body: 'Server configuration error' }; }
    try {
        const r = await surveiller(supabase);
        console.log('surveillance:', JSON.stringify(r));
        return { statusCode: 200, body: JSON.stringify(r) };
    } catch (e) {
        console.error('surveillance: run failed:', e && e.message);
        return { statusCode: 500, body: 'Run failed' };
    }
};

exports.surveiller = surveiller;
