// Paiement en plusieurs fois, après l'acompte. L'échéancier vit dans les métadonnées du paiement Stripe de l'acompte
// (fp_etat, fp_plan, fp_email, fp_nom, fp_pm) : aucune table créée. Chaque jour, la fonction planifiée paiement-echeances
// envoie les rappels (3 jours avant), prélève les échéances dues sur la carte enregistrée (clé anti-doublon par essai),
// envoie le reçu ; une carte refusée est réessayée 2 jours après, avec un lien signé pour changer de carte ; au-delà
// des relances choisies dans l'admin, le plan est annulé et les billets ne sont plus valables.
const crypto = require('crypto');
const { getBaseUrl } = require('./url-site');
const fp = require('./paiement-fois');
const mails = require('./emails-site');
const gab = require('./gabarit-mail');
const { delai } = require('./delais');
const { annulerBilletsRembourses } = require('./remboursement');
const { getSupabase } = require('./supabase');
const suivi = require('./suivi-fois');
const push = require('./push');
const dire = require('./push-messages');

const JOUR_MS = 86400000;
const RAPPEL_JOURS = 3;
const NOUVEL_ESSAI_JOURS = 2;
const plusJours = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * JOUR_MS).toISOString().slice(0, 10);
const aujourdhuiUTC = () => new Date().toISOString().slice(0, 10);

/* ---------- e-mails ---------- */

function montant(cents, devise) {
    const d = String(devise || 'eur').toUpperCase();
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: d, currencyDisplay: 'narrowSymbol' }).format((cents || 0) / 100); }
    catch { return (cents / 100).toFixed(2) + ' ' + d; }
}
const dateLisible = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** Envoi Resend avec clé anti-doublon (le même e-mail n'est pas envoyé deux fois en 24 h). Lève si Resend refuse. */
async function envoyerResend({ to, subject, html, cle, headers }) {
    if (!process.env.RESEND_API_KEY || !process.env.TICKET_FROM_EMAIL) throw new Error('Email sending is not configured (RESEND_API_KEY / TICKET_FROM_EMAIL).');
    const r = await fetch('https://api.resend.com/emails', {
        signal: delai(),
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', ...(cle ? { 'Idempotency-Key': cle } : {}) },
        body: JSON.stringify({ from: process.env.TICKET_FROM_EMAIL, to, subject, html, ...(headers ? { headers } : {}) })
    });
    if (!r.ok) throw new Error(`Resend API error ${r.status}: ${await r.text().catch(() => '')}`);
}

/** Tableau de l'échéancier (payé / à venir) en HTML. */
function tableau(plan, devise) {
    const lignes = [{ date: null, montant: plan.acompte, etat: 'paye' }, ...plan.echeances];
    return `<table role="presentation" style="width:100%;border-collapse:collapse;font-size:15px">${lignes.map((e, i) => `
        <tr class="m-trait" style="border-top:1px solid #E3D7C5">
            <td class="m-doux" style="padding:10px 0;color:#6B5B4E">${i + 1}/${lignes.length}</td>
            <td style="padding:10px 8px">${e.date ? mails.echapper(dateLisible(e.date)) : 'Today'}</td>
            <td style="padding:10px 8px;text-align:right;font-weight:600">${mails.echapper(montant(e.montant, devise))}</td>
            <td class="${e.etat === 'paye' ? 'm-paye' : 'm-doux'}" style="padding:10px 0;text-align:right;color:${e.etat === 'paye' ? '#07663F' : '#6B5B4E'}">${e.etat === 'paye' ? 'Paid' : 'Scheduled'}</td>
        </tr>`).join('')}</table>`;
}

/** E-mail { subject, html } du modèle `fp_<type>` (Réglages › E-mails). */
function message(type, v, { plan, devise, bouton } = {}) {
    const m = mails.emails()['fp_' + type];
    const G = 'color:inherit';
    const html = gab.page({ titre: mails.html(m.titre, v, G), rangees: [
        gab.texte(mails.html(m.intro, v, G)),
        plan && gab.rangee(tableau(plan, devise)),
        bouton && gab.rangee(gab.bouton(bouton, mails.html(m.bouton, v, G))),
    ], pied: mails.html(mails.emails().pied, v, G) });
    return { subject: mails.texte(m.sujet, v), html };
}

/* ---------- lien signé « changer de carte » ---------- */

const signer = pi => crypto.createHmac('sha256', String(process.env.ADMIN_SESSION_SECRET || '')).update('fp-carte:' + pi).digest('base64url');

function lienCarte(pi) {
    const base = (getBaseUrl(null) || 'https://makenaevents.com');
    return `${base}/.netlify/functions/paiement-carte?pi=${encodeURIComponent(pi)}&s=${signer(pi)}`;
}

function lienValide(pi, s) {
    if (!process.env.ADMIN_SESSION_SECRET || !pi || !s) return false;
    const a = Buffer.from(signer(pi)), b = Buffer.from(String(s));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------- après l'acompte (webhook) ---------- */

const prenom = nom => String(nom || '').trim().split(/\s+/)[0] || 'there';

/** Trace pour l'écran Ventes, avec les métadonnées qui viennent de changer. Ne lève jamais. */
async function tracer(pi, metadata, base = getSupabase()) {
    if (base) await suivi.noter(base, [suivi.resumer({ ...pi, metadata: { ...pi.metadata, ...metadata } })]);
}

/** Adresse et soirées gardées sur le paiement, puis e-mail de l'échéancier. Rien si déjà fait (renvoi de Stripe). */
async function apresAcompte(stripe, session, envoyer = envoyerResend) {
    const pi = typeof session.payment_intent === 'object' && session.payment_intent ? session.payment_intent : await stripe.paymentIntents.retrieve(session.payment_intent);
    if (!pi || pi.metadata?.fp_email) return false;
    const plan = fp.depuisMeta(pi.metadata?.fp_plan);
    if (!plan) throw new Error('payment plan missing on ' + pi.id);
    const email = session.customer_details?.email || session.customer_email;
    const noms = [...new Set((session.line_items?.data || []).map(li => li.description).filter(Boolean))].join(', ').slice(0, 300);
    const nom = prenom(session.customer_details?.name);
    await mails.chargerEmails().catch(() => false);
    if (email && plan.emails.confirmation) {
        const m = message('confirmation', { event: noms, name: nom, amount: montant(plan.acompte, pi.currency || session.currency) }, { plan, devise: pi.currency || session.currency });
        await envoyer({ to: email, ...m, cle: `fp-confirmation-${pi.id}` });
    }
    await stripe.paymentIntents.update(pi.id, { metadata: { fp_email: email || '', fp_nom: noms, fp_prenom: nom } });
    await tracer(pi);
    return true;
}

/** Nouvelle carte enregistrée (session Stripe « setup ») : gardée sur le plan, échéance refusée réessayée dès le prochain passage. */
async function carteMiseAJour(stripe, session) {
    const parent = session.metadata?.fp_parent;
    if (!parent) return false;
    const si = typeof session.setup_intent === 'object' ? session.setup_intent : await stripe.setupIntents.retrieve(session.setup_intent);
    const pm = typeof si?.payment_method === 'object' ? si.payment_method?.id : si?.payment_method;
    if (!pm) throw new Error('no payment method on setup ' + session.id);
    const pi = await stripe.paymentIntents.retrieve(parent);
    const plan = fp.depuisMeta(pi.metadata?.fp_plan);
    if (!plan) return false;
    const jour = aujourdhuiUTC();
    const echeances = plan.echeances.map(e => (e.etat === 'refuse' ? { ...e, prochain: jour } : e));
    await stripe.paymentIntents.update(parent, { metadata: { fp_pm: pm, fp_plan: fp.versMeta({ ...plan, echeances }) } });
    return true;
}

/** Plan encore actif sur ce paiement (acompte remboursé) : arrêté, plus aucun prélèvement. */
async function arreterPlan(stripe, piId) {
    const pi = await stripe.paymentIntents.retrieve(piId);
    if (pi?.metadata?.fp_etat !== 'actif') return false;
    await stripe.paymentIntents.update(piId, { metadata: { fp_etat: 'annule' } });
    await tracer(pi, { fp_etat: 'annule' });
    return true;
}

/* ---------- passage quotidien ---------- */

async function tousLesPlansActifs(stripe) {
    const liste = [];
    let page;
    do {
        const r = await stripe.paymentIntents.search({ query: "metadata['fp_etat']:'actif'", limit: 100, ...(page ? { page } : {}) });
        liste.push(...(r.data || []).filter(suivi.encaisse)); /* premier paiement jamais encaissé : rien à prélever */
        page = r.has_more ? r.next_page : null;
    } while (page);
    return liste;
}

const estRefusCarte = err => err && (err.type === 'StripeCardError' || err.code === 'authentication_required' || err.raw?.type === 'card_error');

/** Traite un plan ; rend { rappels, payes, refuses, annules, soldes } pour ce plan. */
async function traiterPlan({ stripe, supabase, pi, jour, envoyer }) {
    const c = { rappels: 0, payes: 0, refuses: 0, annules: 0, soldes: 0 };
    const plan = fp.depuisMeta(pi.metadata.fp_plan);
    if (!plan) throw new Error('unreadable plan on ' + pi.id);
    const devise = pi.currency;
    const total = plan.echeances.length + 1;
    const base = { event: pi.metadata.fp_nom || 'your tickets', name: pi.metadata.fp_prenom || 'there' };
    const email = pi.metadata.fp_email;
    const echeances = plan.echeances.map(e => ({ ...e }));
    let etat = 'actif', aPousser = null;
    const mail = async (type, v, cle, extra) => { if (email && plan.emails[type === 'annulation' ? 'echec' : type] && mails.emails()['fp_' + type].actif !== false) await envoyer({ to: email, ...message(type, { ...base, ...v }, { devise, ...extra }), cle }); };

    /* échéances déjà prélevées chez Stripe : un passage coupé entre le prélèvement et l'écriture du plan ne prélève pas deux fois */
    let faites = null;
    const dejaPreleve = async n => {
        faites ??= (await stripe.paymentIntents.list({ customer: pi.customer, limit: 100 })).data || [];
        return faites.some(x => x.status === 'succeeded' && x.metadata?.fp_parent === pi.id && x.metadata?.fp_numero === String(n));
    };

    for (let i = 0; i < echeances.length; i++) {
        const e = echeances[i];
        if (e.etat === 'paye') continue;
        const du = e.etat === 'refuse' ? (e.prochain || e.date) : e.date;
        if (du > jour) {
            if (e.etat === 'a_payer' && plusJours(jour, RAPPEL_JOURS) === e.date) {
                await mail('rappel', { amount: montant(e.montant, devise), date: dateLisible(e.date), n: i + 2, count: total }, `fp-rappel-${pi.id}-${i}`);
                c.rappels++;
            }
            break;
        }
        try {
            const paye = await dejaPreleve(i + 2) ? { status: 'succeeded' } : await stripe.paymentIntents.create({
                amount: e.montant, currency: devise, customer: pi.customer,
                payment_method: pi.metadata.fp_pm || pi.payment_method, off_session: true, confirm: true,
                description: `${base.event} — payment ${i + 2}/${total}`.slice(0, 300),
                metadata: { fp_parent: pi.id, fp_numero: String(i + 2) }
            }, { idempotencyKey: `fp-${pi.id}-${i}-${e.essais}` });
            if (paye.status !== 'succeeded') { const err = new Error('payment ' + paye.status); err.type = 'StripeCardError'; throw err; }
            echeances[i] = { date: e.date, montant: e.montant, etat: 'paye', essais: e.essais };
            c.payes++;
            const fini = echeances.every(x => x.etat === 'paye');
            if (fini) { etat = 'solde'; c.soldes++; }
            await mail('recu', { amount: montant(e.montant, devise), n: i + 2, count: total }, `fp-recu-${pi.id}-${i}`, { plan: { ...plan, echeances } })
                .catch(err => console.error('paiement-echeances: receipt email failed', pi.id, err.message));
        } catch (err) {
            if (!estRefusCarte(err)) throw err;
            const essais = e.essais + 1;
            if (essais > plan.relances) {
                echeances[i] = { ...e, etat: 'refuse', essais };
                etat = 'annule'; c.annules++;
                if (supabase) await annulerBilletsRembourses(supabase, { paymentIntentId: pi.id });
                else console.error('paiement-echeances: Supabase not configured, tickets of', pi.id, 'still valid');
                aPousser = [dire.carte(base.event, 0, devise, true), `${pi.id}-fin`];
                await mail('annulation', {}, `fp-annulation-${pi.id}`).catch(x => console.error('paiement-echeances: cancel email failed', pi.id, x.message));
            } else {
                const prochain = plusJours(jour, NOUVEL_ESSAI_JOURS);
                echeances[i] = { ...e, etat: 'refuse', essais, prochain };
                c.refuses++;
                aPousser = [dire.carte(base.event, e.montant, devise, false), `${pi.id}-${i}-${essais}`];
                await mail('echec', { amount: montant(e.montant, devise), retry: dateLisible(prochain) }, `fp-echec-${pi.id}-${i}-${essais}`, { bouton: lienCarte(pi.id) })
                    .catch(x => console.error('paiement-echeances: declined email failed', pi.id, x.message));
            }
            break;
        }
    }
    const changes = c.payes || c.refuses || c.annules;
    if (changes || etat !== 'actif') {
        const metadata = { fp_etat: etat, fp_plan: fp.versMeta({ ...plan, echeances }) };
        await stripe.paymentIntents.update(pi.id, { metadata });
        await tracer(pi, metadata, supabase);
    }
    /* push à l'équipe une fois l'état gardé chez Stripe */
    if (aPousser) await push.prevenir('carte', aPousser[0], { id: aPousser[1], supabase: supabase || undefined, max: push.MAX_COURT_MS });
    return c;
}

const BUDGET_MS = 18000, PASSAGES = 6; /* 9 h à 14 h UTC (netlify.toml) */
/** Ce plan a-t-il quelque chose à faire ce jour ? 1 : paiement dû (ou plan illisible, à signaler), 2 : rappel, 0 : rien. */
function aTraiter(pi, jour) {
    const plan = fp.depuisMeta(pi.metadata.fp_plan), e = plan && plan.echeances.find(x => x.etat !== 'paye');
    if (!e || (e.etat === 'refuse' ? (e.prochain || e.date) : e.date) <= jour) return 1;
    return e.etat === 'a_payer' && plusJours(jour, RAPPEL_JOURS) === e.date ? 2 : 0;
}

/** Passage du matin sur tous les plans actifs. Plusieurs passages le même jour ne répètent rien : un paiement refusé
 *  attend son nouvel essai, un e-mail déjà parti porte la même clé chez Resend. Une commande en panne n'arrête pas les autres. */
async function traiterEcheances({ stripe, supabase = null, aujourdhui = aujourdhuiUTC(), envoyer = envoyerResend, budget = BUDGET_MS, passage = new Date().getUTCHours() - 9 }) {
    const fin = Date.now() + budget;
    await mails.chargerEmails().catch(() => false);
    const somme = { rappels: 0, payes: 0, refuses: 0, annules: 0, soldes: 0, erreurs: 0 };
    const plans = (await tousLesPlansActifs(stripe)).map(pi => ({ pi, quand: aTraiter(pi, String(aujourdhui).slice(0, 10)) })).filter(x => x.quand);
    /* un rappel ne marque rien sur le plan : d'un passage à l'autre, on commence plus loin, pour que tous partent */
    const dus = plans.filter(x => x.quand === 1), rappels = plans.filter(x => x.quand === 2), debut = Math.floor(rappels.length * (passage % PASSAGES) / PASSAGES);
    for (const [n, { pi }] of [...dus, ...rappels.slice(debut), ...rappels.slice(0, debut)].entries()) {
        /* fonction coupée à 30 s : arrêt net avant, la suite au passage suivant du même matin */
        if (n && Date.now() > fin) { somme.reste = plans.length - n; console.error('paiement-echeances:', somme.reste, 'plans left for the next run'); break; }
        try {
            const c = await traiterPlan({ stripe, supabase, pi, jour: String(aujourdhui).slice(0, 10), envoyer });
            for (const k of Object.keys(c)) somme[k] += c[k];
        } catch (err) {
            somme.erreurs++;
            console.error('paiement-echeances: plan', pi.id, 'not processed:', err && err.message);
        }
    }
    return somme;
}

module.exports = { message, apresAcompte, carteMiseAJour, arreterPlan, traiterEcheances, lienCarte, lienValide, envoyerResend };
