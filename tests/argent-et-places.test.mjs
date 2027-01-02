// Argent et places : codes à usage limité ouverts en parallèle, webhook rejoué après l'ajout d'une soirée, groupe annulé
// pendant un paiement, échéance jamais prélevée deux fois, ambassadeur crédité en plusieurs fois, sommes rendues exactes,
// pass de l'admin comptés, dates limites à l'heure du lieu.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', STRIPE_WEBHOOK_SECRET: 'wh', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
const sessions = new Map(), expirees = [], paiements = new Map();
let n = 0;
fauxModule('stripe', function Stripe() {
  return {
    webhooks: { constructEvent: raw => JSON.parse(raw) },
    checkout: { sessions: {
      create: async s => { const id = 'cs_n' + ++n; sessions.set(id, { id, status: 'open', ...s }); return { id, client_secret: 'sec' }; },
      retrieve: async id => sessions.get(id),
      expire: async id => { const s = sessions.get(id); if (!s || s.status !== 'open') throw new Error('not open'); s.status = 'expired'; expirees.push(id); return s; },
    } },
    coupons: { create: async c => ({ id: 'co', ...c }) }, promotionCodes: { list: async () => ({ data: [] }) },
    paymentIntents: { retrieve: async id => paiements.get(id) || { id, metadata: {} }, update: async (id, p) => ({ id, ...p }) },
  };
});
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const muet = async f => { const e = console.error, l = console.log; console.error = console.log = () => {}; try { return await f(); } finally { console.error = e; console.log = l; } };
const fp = require('../netlify/functions/lib/paiement-fois.js');
const suivi = require('../netlify/functions/lib/suivi-fois.js');
const pcs = require('../netlify/functions/lib/process-checkout-session.js');
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');

/* ---------- codes à usage limité ---------- */
const avecCode = (o = {}) => fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [],
  app_settings: [{ key: 'site:codes_promo', value: JSON.stringify({ codes: [{ code: 'DC10', actif: true, type: 'pourcentage', valeur: 10, portee: 'tout', destinations: [], billets: [], pass: false, fin: '', max: 1, ...o }] }) }] }, { reel: true });
async function payer(base, items = [{ ticketId: 'dc_welcome_party', quantity: 1 }], corps = {}) {
  utiliserBase(base);
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') + n * 1000 });
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  try { return await muet(() => require('../netlify/functions/create-checkout-session.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ items, referralCode: 'DC10', codeSaisi: true, ...corps }) })); }
  finally { globalThis.fetch = vrai; mock.timers.reset(); }
}
const derniere = () => 'cs_n' + n;

test('code à un seul usage : le dernier paiement ouvert ferme le précédent et rend ses places', async () => {
  const b = avecCode(); expirees.length = 0;
  assert.equal((await payer(b)).statusCode, 200); const a = derniere();
  assert.equal((await payer(b)).statusCode, 200); const c = derniere();
  assert.deepEqual(expirees, [a]);
  const resa = id => b.tables.event_ticket_reservations.find(r => r.stripe_session_id === id);
  assert.ok(resa(a).expires_at < resa(c).expires_at, 'places du paiement fermé rendues');
  assert.equal(sessions.get(c).status, 'open');
});

test('code à un seul usage : si l’ancien paiement vient d’être fait, le nouveau est refusé', async () => {
  const b = avecCode();
  await payer(b); sessions.get(derniere()).status = 'complete';
  const r = await payer(b);
  assert.equal(r.statusCode, 409, r.body); assert.match(JSON.parse(r.body).error, /used up/i);
  assert.equal(sessions.get(derniere()).status, 'expired', 'la page refusée n’est pas payable');
});

test('code à 2 usages : le troisième paiement ouvert est refusé, les deux premiers restent', async () => {
  const b = avecCode({ max: 2 }); expirees.length = 0;
  assert.deepEqual([(await payer(b)).statusCode, (await payer(b)).statusCode, (await payer(b)).statusCode], [200, 200, 409]);
  assert.deepEqual(expirees, [derniere()]);
});

test('code à 2 usages : rouvrir son propre paiement ne prend pas une place de plus', async () => {
  const b = avecCode({ max: 2 }); expirees.length = 0;
  await payer(b); const a = derniere();
  assert.equal((await payer(b, undefined, { precedente: a })).statusCode, 200);
  assert.deepEqual(expirees, [a], 'ancienne page fermée');
  assert.equal((await payer(b)).statusCode, 200, 'le 2e usage reste libre pour un autre client');
});

test('ancienne page ouverte avec un autre code : fermée aussi, ses places sont rendues ; une part de groupe jamais', async () => {
  const b = avecCode({ max: 2 }); expirees.length = 0;
  sessions.set('cs_autre', { id: 'cs_autre', status: 'open' }); sessions.set('cs_groupe', { id: 'cs_groupe', status: 'open', metadata: { groupe_resa: 'grp_a_0' } });
  assert.equal((await payer(b, undefined, { precedente: 'cs_autre' })).statusCode, 200);
  assert.deepEqual(expirees, ['cs_autre']);
  assert.equal((await payer(b, undefined, { precedente: 'cs_groupe' })).statusCode, 200);
  assert.deepEqual(expirees, ['cs_autre']);
});

test('code venu d’un lien (pas tapé) et plus disponible : paiement au plein tarif, jamais bloqué', async () => {
  const b = avecCode({ max: 2 });
  await payer(b); await payer(b);
  const r = await payer(b, undefined, { codeSaisi: false });
  assert.equal(r.statusCode, 200, r.body);
  const s = sessions.get(derniere());
  assert.deepEqual([s.status, s.discounts, s.metadata.promo_code], ['open', undefined, undefined]);
});

test('code sans limite : rien n’est retenu ni fermé', async () => {
  const b = avecCode({ max: null }); expirees.length = 0;
  await payer(b); await payer(b);
  assert.equal(expirees.length, 0);
  assert.ok(!b.tables.app_settings.some(l => l.key.startsWith('site:promo-attente:')));
});

test('estPass : VIP, 3X et Elite sont des pass, une soirée non (codes « sans les pass »)', () => {
  assert.deepEqual(['pt27_pass_3', 'pt27_pass_5', 'pt27_pass_all', 'pt27_welcome_party'].map(catalogue.estPass), [true, true, true, false]);
});

test('code « soirées seulement » : refusé sur un 3X', async () => {
  const r = await payer(avecCode({ max: null }), [{ ticketId: 'pt27_pass_3', quantity: 1 }]);
  assert.equal(r.statusCode, 400, r.body);
});

/* ---------- commandes ---------- */
test('webhook rejoué après l’ajout d’une soirée au VIP : aucun billet en plus', async () => {
  const b = fausseBase({ event_orders: [], event_tickets: [], event_ticket_reservations: [], app_settings: [] }, { reel: true }); utiliserBase(b);
  const s = { id: 'cs_vip_rejoue', created: 1760000000, amount_total: 14900, currency: 'eur', payment_status: 'paid', customer_details: { name: 'Ama', email: 'ama@example.com' }, metadata: {} };
  const ligne = [{ description: 'VIP', quantity: 1, amount_subtotal: 14900, price: { product: { metadata: { ticket_id: 'pt27_pass_all', tier_id: 'pass_r1' } } } }];
  const def = catalogue.getTicketDefinition('pt27_pass_all'), avant = def.includedEventIds;
  try {
    def.includedEventIds = avant.slice(1);
    await muet(() => pcs.saveTicketsToSupabase(s, ligne)); const nb = b.tables.event_tickets.length;
    def.includedEventIds = avant;
    await muet(() => pcs.saveTicketsToSupabase(s, ligne));
    assert.equal(b.tables.event_tickets.length, nb);
  } finally { def.includedEventIds = avant; }
});

const PLAN = { fois: 3, acompte: 5000, relances: 2, emails: {}, echeances: [{ date: '2027-02-05', montant: 10000 }, { date: '2027-03-05', montant: 10000 }] };
test('plusieurs fois avec un code ambassadeur : vente créditée au prix entier', async () => {
  const b = fausseBase({ app_settings: [], ambassador_applications: [{ id: 'amb', email: 'zoe@x.co', status: 'approved', discount_code: 'ZOE10' }], ambassador_sales: [] }, { reel: true }); utiliserBase(b);
  paiements.set('pi_amb', { id: 'pi_amb', metadata: { fp_plan: fp.versMeta(PLAN) } });
  await pcs.recordAmbassadorSale(new (require('stripe'))(), { id: 'cs_amb', created: 1760000000, amount_total: 5000, payment_intent: 'pi_amb', customer_details: { email: 'ama@x.co' }, metadata: { fp_fois: '3', referral_code: 'ZOE10' },
    total_details: { breakdown: { discounts: [{ amount: 22000, discount: { coupon: 'co' } }] } } }, { tickets: [] });
  const v = b.tables.ambassador_sales[0];
  assert.deepEqual([v?.ambassador_id, v?.amount_paid_cents, v?.amount_before_discount_cents, v?.discount_amount_cents], ['amb', 25000, 27000, 2000]);
});

test('échéance déjà prélevée chez Stripe mais pas notée : jamais prélevée deux fois', async () => {
  const pi = { id: 'pi_x', status: 'succeeded', currency: 'eur', customer: 'cus', payment_method: 'pm', metadata: { fp_etat: 'actif', fp_plan: fp.versMeta(PLAN), fp_email: 'a@x.co' } }, crees = [];
  const enfant = { status: 'succeeded', metadata: { fp_parent: 'pi_x', fp_numero: '2' } };
  const stripe = { paymentIntents: { search: async () => ({ data: [pi], has_more: false }), list: async () => ({ data: [enfant] }), create: async p => { crees.push(p); return { status: 'succeeded' }; }, update: async (id, p) => Object.assign(pi.metadata, p.metadata) } };
  await muet(() => require('../netlify/functions/lib/echeances.js').traiterEcheances({ stripe, supabase: fausseBase({ app_settings: [] }, { reel: true }), aujourdhui: '2027-02-06', envoyer: async () => {} }));
  assert.equal(crees.length, 0);
  assert.equal(fp.depuisMeta(pi.metadata.fp_plan).echeances[0].etat, 'paye');
});

/* ---------- groupes ---------- */
const groupes = require('../netlify/functions/lib/groupes.js');
const G = { id: 'a1b2c3d4e5f6', ticketId: 'dc_welcome_party', tierId: 'tier_1', montant: 1500, devise: 'eur', nomSoiree: 'Welcome Party', packageEvents: [], cree: '2027-01-01T10:00:00.000Z', expire: '2999-01-01T10:00:00.000Z', clos: false,
  parts: [{ nom: 'Larry', email: 'larry@x.co', t: 'tokLarry00000000' }, { nom: 'Pat', email: 'pat@x.co', t: 'tokPat0000000000' }, { nom: 'Lio', email: 'lio@x.co', t: 'tokLio0000000000' }] };
function baseGroupe(etats) {
  const app = [{ key: groupes.PREFIXE + G.id, value: JSON.stringify(G) }];
  etats.forEach((e, k) => { if (!e) return; const id = `cs_g${++n}`; sessions.set(id, { id, status: e, payment_status: e === 'complete' ? 'paid' : 'unpaid' }); app.push({ key: `site:groupe-session:${G.id}_${k}`, value: id }); });
  const b = fausseBase({ app_settings: app, event_ticket_reservations: G.parts.map((_, k) => ({ stripe_session_id: `grp_${G.id}_${k}`, ticket_id: G.ticketId, status: 'pending', expires_at: G.expire })) }, { reel: true });
  utiliserBase(b); return b;
}
const annuler = require('../netlify/functions/groupe-annuler.js'); annuler.envoyer = async () => {};
const libre = (b, k) => b.tables.event_ticket_reservations[k].expires_at < G.expire;
const post = corps => muet(() => annuler.handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '10.7.0.' + ++n }, body: JSON.stringify({ g: G.id, t: 'tokLarry00000000', ...corps }) }));

test('ami retiré pendant qu’il paie : sa page Stripe est fermée, sa place rendue', async () => {
  const b = baseGroupe([null, 'open']);
  assert.equal((await post({ ami: 1 })).statusCode, 200);
  assert.equal(sessions.get(`cs_g${n - 1}`).status, 'expired'); assert.ok(libre(b, 1));
});

test('ami qui vient de payer (webhook pas encore reçu) : retrait refusé, place gardée', async () => {
  const b = baseGroupe([null, 'complete']);
  assert.equal((await post({ ami: 1 })).statusCode, 409); assert.ok(!libre(b, 1));
});

test('groupe annulé : pages ouvertes fermées, part déjà payée gardée', async () => {
  const b = baseGroupe([null, 'open', 'complete']);
  assert.equal((await post({ tout: true, annuler: true })).statusCode, 200);
  assert.deepEqual([0, 1, 2].map(k => libre(b, k)), [true, true, false]);
});

test('part de groupe remboursée : sa place repart en vente', async () => {
  const b = baseGroupe([null, 'complete']), cs = b.tables.app_settings.at(-1).value;
  b.tables.event_orders = [{ id: 'o', stripe_session_id: cs, stripe_payment_intent_id: 'pi_part' }];
  b.tables.event_ticket_reservations.forEach(r => { r.status = 'paid'; });
  await require('../netlify/functions/lib/remboursement.js').annulerBilletsRembourses(b, { paymentIntentId: 'pi_part' });
  assert.deepEqual(b.tables.event_ticket_reservations.map(r => r.status), ['paid', 'refunded', 'paid']);
});

/* ---------- argent rendu ---------- */
const evt = (type, object) => ({ httpMethod: 'POST', headers: { 'stripe-signature': 's' }, body: JSON.stringify({ type, data: { object } }) });
const webhook = (type, o) => muet(() => require('../netlify/functions/stripe-webhook.js').handler(evt(type, o)));
test('remboursements d’un plan : somme notée par paiement, sans doublon au renvoi', async () => {
  const b = fausseBase({ app_settings: [], event_orders: [], event_tickets: [], event_ticket_reservations: [] }, { reel: true }); utiliserBase(b);
  const c = (id, metadata, amount_refunded) => ({ id, payment_intent: 'pi_' + id, amount_refunded, refunded: false, currency: 'eur', metadata });
  await webhook('charge.refunded', c('ch1', { fp_parent: 'pi_plan' }, 4000));
  await webhook('charge.refunded', c('ch1', { fp_parent: 'pi_plan' }, 4000));
  await webhook('charge.refunded', { ...c('ch2', { fp_plan: '{}' }, 5000), payment_intent: 'pi_plan' });
  await webhook('charge.refunded', c('ch3', {}, 900));
  await webhook('charge.refunded', c('ch1', { fp_parent: 'pi_plan' }, 1000)); /* ancien message renvoyé en retard */
  assert.deepEqual([...await suivi.lireRendus(b)], [['pi_plan', 9000]]);
});

test('Ventes : rendu d’un plan = argent vraiment rendu, jamais le prix entier des billets', () => {
  const { normaliser } = require('../netlify/functions/lib/ventes-tableau.js');
  const plan = etat => new Map([['pi_a', { etat, suite: 10000, reste: 0, payes: 2, fois: 3 }]]);
  const rendu = (etat, rendus) => normaliser({ commandes: suivi.avecSuites([{ id: 1, stripe_payment_intent_id: 'pi_a', amount_total: 5000 }], plan(etat), rendus), billets: [{ order_id: 1, ticket_id: 'x', status: 'refunded', ticket_tier_amount: 30000 }] }).commandes[0].rembourse;
  assert.deepEqual([rendu('annule'), rendu('annule', new Map([['pi_a', 15000]])), rendu('echoue')], [5000, 15000, 0]);
});

test('Ventes : plan arrêté avec une partie rendue = « en partie », tout rendu = « remboursée »', async () => {
  const { statutDe } = await import('../assets/admin/ventes-dash-calc.js');
  const c = rembourse => ({ quantite: 1, annules: 1, montant: 15000, rembourse, fois: { etat: 'annule', payes: 2, fois: 3 } });
  assert.deepEqual([statutDe(c(5000)), statutDe(c(15000))], ['partiel', 'rembourse']);
});

test('notification de remboursement : les billets ne sont dits annulés que s’ils le sont', () => {
  const dire = require('../netlify/functions/lib/push-messages.js'), c = { id: 'ch', refunded: true, amount_refunded: 4000, currency: 'eur' };
  const texte = cas => JSON.stringify(dire.remboursement(c, cas));
  assert.match(texte('billets'), /plus valables/); assert.match(texte('echeance'), /ne changent pas/); assert.doesNotMatch(texte('autre'), /billets/);
});

test('paiement confirmé plus tard (virement) : les billets sont créés', async () => {
  const b = fausseBase({ app_settings: [], event_orders: [], event_tickets: [], event_ticket_reservations: [], ambassador_applications: [], ambassador_sales: [] }, { reel: true }); utiliserBase(b);
  sessions.set('cs_tard', { id: 'cs_tard', created: 1760000000, payment_status: 'paid', amount_total: 2000, currency: 'usd', payment_intent: 'pi_tard', metadata: {}, customer_details: { email: 'ada@example.com', name: 'Ada' },
    line_items: { data: [{ description: 'Billet', quantity: 1, amount_subtotal: 2000, price: { product: { metadata: { ticket_id: 'dc_welcome_party', tier_id: 'tier_1' } } } }] } });
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  try { await webhook('checkout.session.async_payment_succeeded', { id: 'cs_tard', payment_status: 'paid' }); } finally { globalThis.fetch = vrai; }
  assert.equal(b.tables.event_tickets.length, 1);
});

/* ---------- pass de l'admin et dates ---------- */
test('pass créé dans l’admin : ses ventes sont comptées sur les réservations', async () => {
  const { versCatalogue } = require('../netlify/functions/lib/site-tickets.js');
  const fiche = o => versCatalogue({ id: 'site_pass', nom: 'Pass', date: '2027-07-01', paliers: [{ nom: 'R1', prix: 50, capacite: 10 }], ...o });
  assert.deepEqual([fiche({ inclut: [{ billet: 'dc_welcome_party' }, { billet: 'dc_rnb_day_party' }] })?.compteParReservations, fiche({})?.compteParReservations], [true, undefined]);
});

test('date limite : jour du lieu (Portimão, Paris, sinon Washington), pas le jour UTC', async () => {
  const { jourAuLieu } = await import('../assets/admin/billets-fin.js'), d = new Date('2027-07-01T23:30:00Z');
  assert.deepEqual(['Portimão, Portugal', 'Paris', 'Washington, DC'].map(l => jourAuLieu(l, d)), ['2027-07-02', '2027-07-02', '2027-07-01']);
});
