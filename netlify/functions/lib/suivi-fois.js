// Suivi des paiements en plusieurs fois (Admin › Ventes). La vérité est chez Stripe (métadonnées du premier paiement,
// lib/echeances.js). Une trace par plan est gardée dans app_settings « site:fois-suivi:<paiement> », sans nom ni e-mail :
// l'écran Ventes montre le vrai montant encaissé sans attendre Stripe. Écrite à l'acompte, à chaque prélèvement et quand la
// liste s'ouvre ; un échec d'écriture est journalisé et ne bloque jamais un paiement.
const fp = require('./paiement-fois');
const { toutesLignes } = require('./lignes');

const PREFIXE = 'site:fois-suivi:';
const DELAI_TRACE_MS = 4000;
const CLE_LU = 'site:fois-lu'; /* dernière lecture complète chez Stripe (hors du préfixe des traces) */
const LECTURE_MS = 10 * 60000;
const RANG = { cours: 0, refuse: 1, solde: 2, echoue: 2, annule: 2 }; /* un plan avance, il ne revient pas en arrière */
const ETATS_STRIPE = ['actif', 'solde', 'annule'];

/** « cours », « refuse » (carte refusée, nouvel essai prévu), « solde », « echoue » (arrêté faute de paiement) ou « annule » (remboursé). */
function etatDe(etatStripe, plan) {
    const refuse = plan.echeances.find(e => e.etat === 'refuse');
    if (etatStripe === 'solde') return 'solde';
    if (etatStripe === 'annule') return refuse && refuse.essais > plan.relances ? 'echoue' : 'annule';
    return refuse ? 'refuse' : 'cours';
}

/** Un plan lisible par l'admin, montants en centimes ; null si l'échéancier est illisible. */
function resumer(pi) {
    const meta = (pi && pi.metadata) || {}, plan = fp.depuisMeta(meta.fp_plan);
    if (!plan || !Number.isFinite(plan.acompte)) return null;
    const cree = pi.created ? new Date(pi.created * 1000).toISOString() : '';
    const echeances = [{ date: cree.slice(0, 10), montant: plan.acompte, etat: 'paye' }, ...plan.echeances.map(({ date, montant, etat, prochain }) => ({ date, montant, etat, ...(prochain ? { prochain } : {}) }))];
    const somme = l => l.reduce((s, e) => s + (Number(e.montant) || 0), 0);
    const etat = etatDe(meta.fp_etat, plan), ouvert = etat === 'cours' || etat === 'refuse';
    const payees = echeances.filter(e => e.etat === 'paye'), dues = ouvert ? echeances.filter(e => e.etat !== 'paye') : [];
    return {
        id: pi.id, etat, cree, devise: String(pi.currency || 'eur').toLowerCase(), nom: meta.fp_prenom || '', email: meta.fp_email || '', billet: meta.fp_nom || '',
        paye: somme(payees), suite: somme(payees.slice(1)), reste: somme(dues), payes: payees.length, fois: echeances.length,
        prochaine: dues[0] ? { date: dues[0].prochain || dues[0].date, montant: dues[0].montant } : null, echeances,
    };
}

/** Premier paiement vraiment encaissé : Stripe garde aussi les essais refusés ou abandonnés, avec le même échéancier. */
const encaisse = pi => pi.status === 'succeeded';

/** Tous les plans chez Stripe : en cours, soldés, arrêtés. */
async function lister(stripe) {
    const query = ETATS_STRIPE.map(e => `metadata['fp_etat']:'${e}'`).join(' OR '), liste = [];
    let page;
    do {
        const r = await stripe.paymentIntents.search({ query, limit: 100, ...(page ? { page } : {}) });
        liste.push(...(r.data || []).filter(encaisse));
        page = r.has_more ? r.next_page : null;
    } while (page);
    return liste;
}

/** Traces gardées : Map(paiement → { etat, suite, reste, payes, fois }). */
async function lire(supabase) {
    const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', `${PREFIXE}%`).order('key', { ascending: true }));
    const m = new Map();
    for (const l of lignes) { try { const v = JSON.parse(l.value); if (v && v.etat) m.set(l.key.slice(PREFIXE.length), v); } catch { console.error('suivi-fois : trace illisible', l.key); } }
    return m;
}

/** Garde la trace des plans qui ont changé. Un plan ne recule pas : la recherche Stripe a parfois une minute de retard.
 *  Ne lève jamais, et n'attend pas une base muette : les prélèvements passent avant. */
async function noter(supabase, plans, delaiMs = DELAI_TRACE_MS) {
    let minuterie;
    const trop = new Promise((_, ko) => { minuterie = setTimeout(() => ko(new Error('base trop lente')), delaiMs); });
    try { await Promise.race([ecrire(supabase, plans), trop]); }
    catch (e) { console.error('suivi-fois : trace non gardée', e && e.message); }
    finally { clearTimeout(minuterie); }
}

const avance = (a, v) => v.payes > a.payes || (v.payes === a.payes && RANG[v.etat] >= RANG[a.etat]);

async function ecrire(supabase, plans) {
    const deja = await lire(supabase);
    const lignes = plans.filter(Boolean).map(({ id, etat, suite, reste, payes, fois }) => ({ id, v: { etat, suite, reste, payes, fois } }))
        .filter(({ id, v }) => { const a = deja.get(id); return !a || (avance(a, v) && JSON.stringify(a) !== JSON.stringify(v)); })
        .map(({ id, v }) => ({ key: PREFIXE + id, value: JSON.stringify(v) }));
    if (!lignes.length) return;
    const { error } = await supabase.from('app_settings').upsert(lignes, { onConflict: 'key' });
    if (error) throw error;
}

/** Traces à jour, pour l'écran Ventes : Stripe est relu au plus toutes les 10 minutes. Sans cela, une commande payée en
 *  plusieurs fois avant l'arrivée du suivi serait dite « Payée ». Stripe muet ou en panne : les traces connues. */
async function aJour(supabase, creer, maintenant = Date.now(), delaiMs = DELAI_TRACE_MS) {
    const [traces, { data, error }] = await Promise.all([lire(supabase), supabase.from('app_settings').select('value').eq('key', CLE_LU).maybeSingle()]);
    if (!error && data && maintenant - Date.parse(data.value) < LECTURE_MS) return traces;
    let minuterie;
    const trop = new Promise((_, ko) => { minuterie = setTimeout(() => ko(new Error('Stripe trop lent')), delaiMs); });
    try {
        const plans = (await Promise.race([lister(creer()), trop])).map(resumer).filter(Boolean);
        for (const { id, etat, suite, reste, payes, fois } of plans) {
            const v = { etat, suite, reste, payes, fois }, a = traces.get(id);
            if (!a || avance(a, v)) traces.set(id, v);
        }
        await noter(supabase, plans);
        const { error: refus } = await supabase.from('app_settings').upsert({ key: CLE_LU, value: new Date(maintenant).toISOString() }, { onConflict: 'key' });
        if (refus) console.error('suivi-fois : date de lecture non gardée', refus.message);
    } catch (e) { console.error('suivi-fois : Stripe non relu', e && e.message); }
    finally { clearTimeout(minuterie); }
    return traces;
}

/* Argent rendu sur une commande en plusieurs fois : une clé par paiement remboursé (« site:fois-rendu:<plan>:<charge> »,
   centimes). Le prix des billets ne le dit pas : rendre le premier paiement annule les billets, pas toute la somme. */
const PREFIXE_RENDU = 'site:fois-rendu:';
/** Plan (premier paiement) d'un paiement Stripe, ou '' : Stripe recopie les métadonnées du paiement sur la charge. */
const planDe = charge => String(charge?.metadata?.fp_parent || (charge?.metadata?.fp_plan && (charge.payment_intent?.id || charge.payment_intent)) || '');
async function noterRendu(supabase, charge) {
    const plan = planDe(charge);
    if (!plan || !charge.id) return;
    const key = `${PREFIXE_RENDU}${plan}:${charge.id}`, somme = Number(charge.amount_refunded) || 0;
    const { data: deja, error: lecture } = await supabase.from('app_settings').select('value').eq('key', key).maybeSingle();
    if (lecture) throw lecture;
    if (deja && Number(deja.value) >= somme) return; /* la somme de Stripe est cumulée : un ancien message en retard ne la baisse pas */
    const { error } = await supabase.from('app_settings').upsert({ key, value: String(somme) }, { onConflict: 'key' });
    if (error) throw error;
}
/** Argent rendu par plan : Map(paiement → centimes). */
async function lireRendus(supabase) {
    const lignes = await toutesLignes(() => supabase.from('app_settings').select('key, value').like('key', `${PREFIXE_RENDU}%`).order('key', { ascending: true }));
    const m = new Map();
    for (const l of lignes) { const plan = l.key.slice(PREFIXE_RENDU.length).split(':')[0]; m.set(plan, (m.get(plan) || 0) + (Number(l.value) || 0)); }
    return m;
}

/** Commandes avec leurs paiements suivants dans le montant (datés de la commande, comme le solde d'un voyage). */
function avecSuites(commandes, traces, rendus = new Map()) {
    return commandes.map(o => {
        const s = traces.get(o.stripe_payment_intent_id);
        return s ? { ...o, amount_total: (Number(o.amount_total) || 0) + (Number(s.suite) || 0), fois: rendus.has(o.stripe_payment_intent_id) ? { ...s, rendu: rendus.get(o.stripe_payment_intent_id) } : s } : o;
    });
}

module.exports = { PREFIXE, encaisse, resumer, lister, lire, aJour, noter, avecSuites, noterRendu, lireRendus, planDe };
