// Paiement en plusieurs fois, après l'acompte : e-mail d'échéancier, rappel 3 jours avant, prélèvement sur la carte
// enregistrée (clé anti-doublon), reçu, refus puis nouvel essai 2 jours après, annulation des billets après les
// relances, plan soldé, lien signé pour changer de carte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
const fp = require('../netlify/functions/lib/paiement-fois.js');
const ech = require('../netlify/functions/lib/echeances.js');

const PLAN = { fois: 3, acompte: 2000, total: 6000, echeances: [{ date: '2027-04-05', montant: 2000 }, { date: '2027-05-05', montant: 2000 }], relances: 2, emails: { confirmation: true, rappel: true, recu: true, echec: true } };
const PI = (o = {}) => ({ id: 'pi_1', status: 'succeeded', currency: 'eur', customer: 'cus_1', payment_method: 'pm_1', metadata: { fp_etat: 'actif', fp_plan: fp.versMeta(PLAN), fp_email: 'ada@example.com', fp_nom: 'Welcome Party', ...o } });

/** Faux Stripe : `refus` = liste des appels de prélèvement refusés (par ordre). */
function fauxStripe({ pis = [PI()], refus = [], enfants = [] } = {}) {
  const s = { crees: [], majs: [], cles: [] };
  s.paymentIntents = {
    search: async () => ({ data: pis, has_more: false }),
    list: async () => ({ data: enfants, has_more: false }),
    create: async (p, o) => {
      s.crees.push(p); s.cles.push(o && o.idempotencyKey);
      if (refus[s.crees.length - 1]) { const e = new Error('Your card was declined.'); e.type = 'StripeCardError'; throw e; }
      return { id: 'pi_e' + s.crees.length, status: 'succeeded' };
    },
    update: async (id, p) => { s.majs.push([id, p]); const pi = pis.find(x => x.id === id); if (pi) Object.assign(pi.metadata, p.metadata); return pi; },
  };
  return s;
}
const envois = () => { const l = []; const f = async m => { l.push(m); }; f.liste = l; return f; };
const planDe = pi => fp.depuisMeta(pi.metadata.fp_plan);

test('versMeta garde e-mails, essais et prochain essai ; reste sous 500 caractères', () => {
  const m = fp.versMeta({ ...PLAN, emails: { confirmation: true, rappel: false, recu: true, echec: true }, echeances: [...PLAN.echeances, { date: '2027-06-05', montant: 1, etat: 'refuse', essais: 1, prochain: '2027-06-07' }, ...Array(1).fill({ date: '2027-07-05', montant: 99999 })] });
  assert.ok(m.length < 500);
  const p = fp.depuisMeta(m);
  assert.deepEqual(p.emails, { confirmation: true, rappel: false, recu: true, echec: true });
  assert.equal(p.echeances[2].prochain, '2027-06-07');
  assert.equal(p.echeances[2].essais, 1);
});

test('planCommande : un e-mail coupé dans une règle est coupé pour la commande', () => {
  const R = { billet: 'a', fois: 3, acompte_type: 'montant', acompte: 20, jours_avant: 0, emails: { rappel: false } };
  const p = fp.planCommande({ articles: [{ ticketId: 'a', quantite: 1, montant: 6000, date: '2027-12-01' }], total: 6000, config: { regles: [R] }, aujourdhui: '2027-01-01' });
  assert.equal(p.emails.rappel, false);
  assert.equal(p.emails.recu, true);
});

test('rappel 3 jours avant, une seule fois par jour (clé anti-doublon), rien d’autre ce jour-là', async () => {
  const s = fauxStripe(); const env = envois();
  const r = await ech.traiterEcheances({ stripe: s, aujourdhui: '2027-04-02', envoyer: env });
  assert.equal(r.rappels, 1);
  assert.equal(s.crees.length, 0);
  assert.equal(env.liste[0].to, 'ada@example.com');
  assert.match(env.liste[0].subject, /^Heads-up: .+ on April 5, 2027$/);
  assert.match(env.liste[0].cle, /pi_1/);
});

test('échéance du jour : prélèvement hors session sur la carte enregistrée, reçu, plan mis à jour', async () => {
  const pi = PI(); const s = fauxStripe({ pis: [pi] }); const env = envois();
  const r = await ech.traiterEcheances({ stripe: s, aujourdhui: '2027-04-05', envoyer: env });
  assert.equal(r.payes, 1);
  const { amount, currency, customer, payment_method, off_session, confirm } = s.crees[0];
  assert.deepEqual({ amount, currency, customer, payment_method, off_session, confirm }, { amount: 2000, currency: 'eur', customer: 'cus_1', payment_method: 'pm_1', off_session: true, confirm: true });
  assert.equal(s.crees[0].metadata.fp_parent, 'pi_1');
  assert.equal(s.cles[0], 'fp-pi_1-0-0');
  assert.equal(planDe(pi).echeances[0].etat, 'paye');
  assert.equal(pi.metadata.fp_etat, 'actif');
  assert.ok(env.liste.some(m => /receipt|payment received/i.test(m.subject)));
});

test('dernière échéance payée : plan soldé ; une échéance oubliée (jour manqué) est rattrapée', async () => {
  const pi = PI(); const s = fauxStripe({ pis: [pi] });
  await ech.traiterEcheances({ stripe: s, aujourdhui: '2027-05-06', envoyer: envois() });
  assert.equal(s.crees.length, 2, 'les deux échéances passées sont prélevées');
  assert.equal(pi.metadata.fp_etat, 'solde');
});

test('carte refusée : e-mail avec lien pour changer de carte, nouvel essai 2 jours après, puis annulation après les relances', async () => {
  process.env.ADMIN_SESSION_SECRET = 'secret-test'; process.env.SITE_URL = 'https://makenaevents.com';
  const base = fausseBase({ event_orders: [{ id: 'o1', stripe_payment_intent_id: 'pi_1', stripe_session_id: 'cs_1' }], event_tickets: [{ order_id: 'o1', ticket_code: 'T1', status: 'valid' }], event_ticket_reservations: [{ stripe_session_id: 'cs_1', status: 'paid' }] });
  const pi = PI(); const s = fauxStripe({ pis: [pi], refus: [true, true, true] }); const env = envois();
  const r1 = await ech.traiterEcheances({ stripe: s, supabase: base, aujourdhui: '2027-04-05', envoyer: env });
  assert.equal(r1.refuses, 1);
  let e = planDe(pi).echeances[0];
  assert.deepEqual([e.etat, e.essais, e.prochain], ['refuse', 1, '2027-04-07']);
  const mail = env.liste.find(m => /^Your payment for .+ didn't go through$/.test(m.subject));
  assert.ok(mail, 'e-mail d’échec envoyé');
  const lien = /href="([^"]*paiement-carte[^"]*)"/.exec(mail.html)[1].replace(/&amp;/g, '&');
  const u = new URL(lien);
  assert.ok(ech.lienValide(u.searchParams.get('pi'), u.searchParams.get('s')));
  assert.equal(ech.lienValide('pi_2', u.searchParams.get('s')), false);

  await ech.traiterEcheances({ stripe: s, supabase: base, aujourdhui: '2027-04-06', envoyer: env });
  assert.equal(s.crees.length, 1, 'pas de nouvel essai avant 2 jours');
  await ech.traiterEcheances({ stripe: s, supabase: base, aujourdhui: '2027-04-07', envoyer: env });
  assert.equal(s.cles[1], 'fp-pi_1-0-1');
  assert.equal(pi.metadata.fp_etat, 'actif');
  await ech.traiterEcheances({ stripe: s, supabase: base, aujourdhui: '2027-04-09', envoyer: env });
  assert.equal(pi.metadata.fp_etat, 'annule', '3 refus pour 2 relances : annulé');
  assert.equal(base.tables.event_tickets[0].status, 'refunded', 'billets plus valables');
  assert.ok(env.liste.some(m => /cancel/i.test(m.subject)));
  delete process.env.ADMIN_SESSION_SECRET; delete process.env.SITE_URL;
});

test('e-mails coupés par l’admin : aucun rappel ni reçu, le prélèvement a bien lieu', async () => {
  const pi = PI({ fp_plan: fp.versMeta({ ...PLAN, emails: { confirmation: true, rappel: false, recu: false, echec: true } }) });
  const s = fauxStripe({ pis: [pi] }); const env = envois();
  await ech.traiterEcheances({ stripe: s, aujourdhui: '2027-04-02', envoyer: env });
  await ech.traiterEcheances({ stripe: s, aujourdhui: '2027-04-05', envoyer: env });
  assert.equal(env.liste.length, 0);
  assert.equal(s.crees.length, 1);
});

test('une commande en panne n’arrête pas les autres', async () => {
  const casse = PI(); casse.id = 'pi_casse'; casse.metadata.fp_plan = '{pas du json';
  const pi = PI(); const s = fauxStripe({ pis: [casse, pi] });
  const r = await ech.traiterEcheances({ stripe: s, aujourdhui: '2027-04-05', envoyer: envois() });
  assert.equal(r.payes, 1);
  assert.equal(r.erreurs, 1);
});

/* ---------- webhook ---------- */
const SESSIONS = {}; const PIS = {}; const MAJ = [];
fauxModule('stripe', function Stripe() {
  return {
    webhooks: { constructEvent: raw => JSON.parse(raw) },
    checkout: { sessions: { retrieve: async id => SESSIONS[id] } },
    paymentIntents: { update: async (id, p) => { MAJ.push([id, p]); Object.assign(PIS[id].metadata, p.metadata); return PIS[id]; }, retrieve: async id => PIS[id] },
    setupIntents: { retrieve: async id => ({ id, payment_method: 'pm_neuf' }) },
  };
});
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const webhook = ev => require('../netlify/functions/stripe-webhook.js').handler(ev);
const muet = async f => { const e = console.error, l = console.log; console.error = console.log = () => {}; try { return await f(); } finally { console.error = e; console.log = l; } };
const evt = (obj, type = 'checkout.session.completed') => ({ httpMethod: 'POST', headers: { 'stripe-signature': 's' }, body: JSON.stringify({ type, data: { object: obj } }) });

test('webhook : acompte payé → e-mail de l’échéancier, adresse et billets gardés sur le paiement ; pas de second e-mail au renvoi', async () => {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'wh', SUPABASE_URL: 'https://b.test', SUPABASE_SERVICE_ROLE_KEY: 'k', RESEND_API_KEY: 're', TICKET_FROM_EMAIL: 'tickets@makenaevents.com' });
  utiliserBase(fausseBase({ event_orders: [], event_tickets: [], event_ticket_reservations: [], ambassador_applications: [], ambassador_sales: [] }, { reel: true }));
  PIS.pi_w = { id: 'pi_w', currency: 'eur', customer: 'cus_1', payment_method: 'pm_1', metadata: { fp_etat: 'actif', fp_plan: fp.versMeta(PLAN) } };
  SESSIONS.cs_w = { id: 'cs_w', created: 1700000000, payment_status: 'paid', amount_total: 2000, currency: 'eur', payment_intent: PIS.pi_w, metadata: { fp_fois: '3' }, customer_details: { email: 'ada@example.com', name: 'Ada' }, line_items: { data: [{ quantity: 1, description: 'Welcome Party', amount_total: 2000, price: { product: { metadata: {} } } }] } };
  const vrai = globalThis.fetch; const mails = [];
  globalThis.fetch = async (u, o) => { if (String(u).includes('resend')) mails.push(JSON.parse(o.body)); return new Response('{"id":"e"}', { status: 200 }); };
  try {
    const r = await muet(() => webhook(evt({ id: 'cs_w', payment_status: 'paid' })));
    assert.equal(r.statusCode, 200);
    assert.equal(PIS.pi_w.metadata.fp_email, 'ada@example.com');
    assert.match(PIS.pi_w.metadata.fp_nom, /Welcome Party/);
    const conf = mails.filter(m => /payment plan|schedule/i.test(m.subject));
    assert.equal(conf.length, 1);
    assert.match(conf[0].html, /€20\.00/);
    await muet(() => webhook(evt({ id: 'cs_w', payment_status: 'paid' })));
    assert.equal(mails.filter(m => /payment plan|schedule/i.test(m.subject)).length, 1, 'pas de doublon');
  } finally { globalThis.fetch = vrai; }
});

test('webhook : nouvelle carte enregistrée → gardée sur le plan, échéance refusée réessayée tout de suite', async () => {
  const plan = { ...PLAN, echeances: [{ ...PLAN.echeances[0], etat: 'refuse', essais: 1, prochain: '2099-01-01' }, PLAN.echeances[1]] };
  PIS.pi_c = { id: 'pi_c', metadata: { fp_etat: 'actif', fp_plan: fp.versMeta(plan) } };
  const r = await muet(() => webhook(evt({ id: 'cs_setup', mode: 'setup', status: 'complete', payment_status: 'no_payment_required', setup_intent: 'seti_1', metadata: { fp_parent: 'pi_c' } })));
  assert.equal(r.statusCode, 200);
  assert.equal(PIS.pi_c.metadata.fp_pm, 'pm_neuf');
  const e = fp.depuisMeta(PIS.pi_c.metadata.fp_plan).echeances[0];
  assert.ok(e.prochain <= new Date().toISOString().slice(0, 10));
});

test('fonction paiement-carte : lien signé → page Stripe d’enregistrement de carte ; lien faux → 403', async () => {
  process.env.ADMIN_SESSION_SECRET = 'secret-test'; process.env.SITE_URL = 'https://makenaevents.com';
  const ok = new URL(ech.lienCarte('pi_c'));
  PIS.pi_c.customer = 'cus_9'; PIS.pi_c.currency = 'eur';
  const cree = [];
  const f = require('../netlify/functions/paiement-carte.js');
  const stripe = { paymentIntents: { retrieve: async id => PIS[id] }, checkout: { sessions: { create: async p => { cree.push(p); return { url: 'https://checkout.stripe.com/s' }; } } } };
  const r = await f.traiter({ pi: ok.searchParams.get('pi'), s: ok.searchParams.get('s') }, stripe);
  assert.equal(r.statusCode, 303);
  assert.equal(r.headers.Location, 'https://checkout.stripe.com/s');
  assert.equal(cree[0].mode, 'setup');
  assert.equal(cree[0].customer, 'cus_9');
  assert.equal(cree[0].metadata.fp_parent, 'pi_c');
  const r2 = await f.traiter({ pi: 'pi_c', s: 'faux' }, stripe);
  assert.equal(r2.statusCode, 403);
  /* retour de Stripe : le client lit que sa carte est gardée, ou peut recommencer ; rien n'est créé une seconde fois */
  const lire = u => { const q = new URL(u).searchParams; return f.traiter({ pi: q.get('pi'), s: q.get('s'), carte: q.get('card') }, stripe); };
  const fait = await lire(cree[0].success_url), quitte = await lire(cree[0].cancel_url);
  assert.equal(fait.statusCode, 200); assert.match(fait.body, /card is saved/);
  assert.match(quitte.body, /not changed/); assert.match(quitte.body, /href="[^"]*paiement-carte\?pi=pi_c&amp;s=/);
  assert.equal(cree.length, 1);
  /* Stripe injoignable : jamais « plan introuvable » */
  const muetStripe = { paymentIntents: { retrieve: async () => { throw new Error('timeout'); } } };
  await assert.rejects(f.traiter({ pi: 'pi_c', s: ok.searchParams.get('s') }, muetStripe));
  const absent = await f.traiter({ pi: 'pi_c', s: ok.searchParams.get('s') }, { paymentIntents: { retrieve: async () => { throw Object.assign(new Error('x'), { statusCode: 404 }); } } });
  assert.equal(absent.statusCode, 404);
  delete process.env.ADMIN_SESSION_SECRET;
});

test('webhook : acompte remboursé → le plan s’arrête, plus aucun prélèvement', async () => {
  utiliserBase(fausseBase({ event_orders: [], event_tickets: [], event_ticket_reservations: [] }));
  PIS.pi_r = { id: 'pi_r', metadata: { fp_etat: 'actif', fp_plan: fp.versMeta(PLAN) } };
  const r = await muet(() => webhook(evt({ refunded: true, payment_intent: 'pi_r' }, 'charge.refunded')));
  assert.equal(r.statusCode, 200);
  assert.equal(PIS.pi_r.metadata.fp_etat, 'annule');
});

test('rappel 3 jours avant coupé dans Ventes › Envois automatiques : rien ne part', async () => {
  const mails = createRequire(import.meta.url)('../netlify/functions/lib/emails-site.js'), vrai = mails.emails, charge = mails.chargerEmails, env = envois();
  mails.emails = () => ({ ...vrai(), fp_rappel: { ...vrai().fp_rappel, actif: false } }); mails.chargerEmails = async () => true;
  try { await ech.traiterEcheances({ stripe: fauxStripe(), aujourdhui: '2027-04-02', envoyer: env }); } finally { mails.emails = vrai; mails.chargerEmails = charge; }
  assert.equal(env.liste.length, 0);
});

test('beaucoup de plans : arrêt net avant la limite, paiements dus d’abord, la suite au passage suivant, jamais deux fois', async () => {
  const pi = (id, date) => ({ ...PI({ fp_plan: fp.versMeta({ ...PLAN, echeances: [{ date, montant: 2000 }, { date: '2027-09-05', montant: 2000 }] }) }), id });
  const pis = [pi('pi_rien', '2027-06-01'), pi('pi_rappel', '2027-04-08'), pi('pi_a', '2027-04-05'), pi('pi_b', '2027-04-05')];
  const s = fauxStripe({ pis }), passage = () => ech.traiterEcheances({ stripe: s, aujourdhui: '2027-04-05', envoyer: envois(), budget: -1 });
  const r = await passage();
  assert.deepEqual([r.payes, r.reste], [1, 2], 'le plan sans rien à faire ne compte pas');
  assert.equal(s.crees[0].metadata.fp_parent, 'pi_a');
  await passage(); assert.deepEqual(s.crees.map(c => c.metadata.fp_parent), ['pi_a', 'pi_b']);
  const fin = await passage(); assert.deepEqual([fin.payes, fin.rappels, fin.reste], [0, 1, undefined]);
  assert.equal(s.crees.length, 2);
});

test('rappels trop nombreux pour un passage : chaque passage commence plus loin, tous partent dans la matinée', async () => {
  const pis = Array.from({ length: 12 }, (_, i) => ({ ...PI({ fp_email: `r${i}@example.com`, fp_plan: fp.versMeta({ ...PLAN, echeances: [{ date: '2027-04-08', montant: 2000 }] }) }), id: 'pi_' + i }));
  const vus = new Set();
  for (let passage = 0; passage < 6; passage++) await ech.traiterEcheances({ stripe: fauxStripe({ pis }), aujourdhui: '2027-04-05', budget: -1, passage, envoyer: async m => { vus.add(m.email || m.to || JSON.stringify(m)); } });
  assert.equal(vus.size, 6);
});
