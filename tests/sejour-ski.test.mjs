// Séjour + forfait ski dans un seul paiement : le prix du forfait vient du catalogue (jamais du navigateur),
// le nombre ne dépasse pas celui des voyageurs, et le webhook émet les billets ski une seule fois.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, lignesReglages, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
const trips = require('../netlify/functions/lib/trips.js');
const creees = [];
const SESSIONS = {};
fauxModule('stripe', function Stripe() {
  return {
    webhooks: { constructEvent: raw => JSON.parse(raw) },
    checkout: { sessions: { create: async s => { creees.push(s); return { id: 'cs_1', client_secret: 'sec' }; }, retrieve: async id => SESSIONS[id] } },
  };
});
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });

const CLES = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_PUBLISHABLE_KEY', 'STRIPE_WEBHOOK_SECRET'];
const env = () => Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', STRIPE_WEBHOOK_SECRET: 'wh' });
const nettoyer = () => { for (const k of CLES) delete process.env[k]; trips.oublierSejours(); };
const muet = async f => { const e = console.error, l = console.log; console.error = () => {}; console.log = () => {}; try { return await f(); } finally { console.error = e; console.log = l; } };
let reglages = {};
const sansReseau = async f => { const vrai = globalThis.fetch; globalThis.fetch = async u => new Response(JSON.stringify(lignesReglages(u, reglages)), { status: 200 }); try { return await f(); } finally { globalThis.fetch = vrai; } };

const invite = n => ({ firstName: 'Ada' + n, email: `ada${n}@example.com`, phone: '123456', country: 'US' });
let base;
async function reserver(corps) {
  env(); creees.length = 0;
  base = fausseBase({ trip_bookings: [], trip_booking_guests: [] }); utiliserBase(base);
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-09-01T12:00:00Z') });
  try {
    return await sansReseau(() => muet(() => require('../netlify/functions/trip-booking-checkout.js').handler({ httpMethod: 'POST', headers: { host: 'makenaevents.com' }, body: JSON.stringify({ currency: 'USD', ...corps }) })));
  } finally { mock.timers.reset(); nettoyer(); }
}
const ski = s => s.line_items.filter(l => l.price_data.product_data.metadata && l.price_data.product_data.metadata.ticket_id === 'afriskii_ski_pass');

test('My crew : 3 voyageurs et 2 forfaits ski dans la même session, forfait au prix du catalogue', async () => {
  const r = await reserver({ tripId: 'AS2027', roomType: 'shared', guestCount: 3, guests: [1, 2, 3].map(invite), skiPasses: 2 });
  assert.equal(r.statusCode, 200, r.body);
  const s = creees[0];
  assert.equal(s.line_items[0].price_data.unit_amount, 20000, 'acompte par personne');
  assert.equal(s.line_items[0].quantity, 3);
  const [f] = ski(s);
  assert.ok(f, 'ligne forfait ski');
  assert.equal(f.price_data.unit_amount, 27500);
  assert.equal(f.quantity, 2);
  assert.equal(f.price_data.product_data.metadata.tier_id, 'tier_1');
  assert.equal(s.metadata.ski_passes, '2');
  assert.equal(s.metadata.guest_count, '3');
  const frais = s.line_items.filter(l => l.price_data.product_data.name === 'Processing fee');
  assert.equal(frais.length, 2, 'frais du séjour et frais du forfait');
  assert.equal(frais[1].quantity, 2);
  assert.ok(frais[1].price_data.unit_amount > 0);
});

test('paiement complet à 4 : prix entier par personne, sans forfait aucune ligne ski', async () => {
  const r = await reserver({ tripId: 'AS2027', roomType: 'shared', guestCount: 4, guests: [1, 2, 3, 4].map(invite), paymentType: 'full' });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(creees[0].line_items[0].price_data.unit_amount, 85000);
  assert.equal(creees[0].line_items[0].quantity, 4);
  assert.equal(ski(creees[0]).length, 0);
  assert.equal(creees[0].metadata.ski_passes, undefined);
  assert.equal(base.tables.trip_bookings[0].balance_total, 0);
});

test('forfaits ski refusés : plus que de voyageurs, nombre invalide, séjour sans forfait ; rien n’est créé', async () => {
  for (const [corps, quoi] of [
    [{ tripId: 'AS2027', roomType: 'shared', guestCount: 2, guests: [1, 2].map(invite), skiPasses: 3 }, 'plus que de voyageurs'],
    [{ tripId: 'AS2027', roomType: 'shared', guestCount: 1, guests: [invite(1)], skiPasses: -1 }, 'négatif'],
    [{ tripId: 'AS2027', roomType: 'shared', guestCount: 1, guests: [invite(1)], skiPasses: 1.5 }, 'non entier'],
    [{ tripId: 'AS2027', roomType: 'shared', guestCount: 1, guests: [invite(1)], skiPasses: 'x' }, 'texte'],
    [{ tripId: 'PC2026', roomType: 'single', guests: [invite(1)], skiPasses: 1 }, 'séjour sans forfait'],
  ]) {
    const r = await reserver(corps);
    assert.equal(r.statusCode, 400, quoi + ' : ' + r.body);
    assert.equal(creees.length, 0, quoi);
    assert.equal(base.tables.trip_bookings.length, 0, quoi);
  }
});

const ligneSki = n => ({ description: 'Afriskii x Makena — Ski & Snowboard Day Pass', quantity: n, amount_subtotal: 27500 * n, amount_total: 27500 * n, price: { product: { metadata: { ticket_id: 'afriskii_ski_pass', tier_id: 'tier_1', tier_name: 'Ski / Snowboard Day Pass', tier_amount: '27500' } } } });
const SEJOUR = { description: 'Makena Snow Escape 2027 — Stay Slay', quantity: 3, amount_subtotal: 60000, amount_total: 60000, price: { product: { metadata: {} } } };
const FRAIS = { description: 'Processing fee', quantity: 3, amount_subtotal: 1900, amount_total: 1900, price: { product: { metadata: {} } } };
const PAYEE = { id: 'cs_ski', amount_total: 118900, currency: 'usd', created: 1700000000, payment_intent: 'pi_ski', payment_status: 'paid', customer_details: { name: 'Ada One', email: 'ada1@example.com' }, metadata: { booking_type: 'trip', booking_id: 'b1', booking_ref: 'AS2027-AB', payment_type: 'deposit', guest_count: '3', ski_passes: '2' }, line_items: { data: [SEJOUR, FRAIS, ligneSki(2), { ...FRAIS, quantity: 2, amount_total: 1700 }] } };
const RESA = () => ({ id: 'b1', booking_ref: 'AS2027-AB', trip_id: 'AS2027', payment_status: 'pending', price_per_person: 85000, guest_count: 3, deposit_total: 60000 });
const evenement = s => { SESSIONS[s.id] = s; return { httpMethod: 'POST', headers: { 'stripe-signature': 's' }, body: JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: s.id, payment_status: 'paid' } } }) }; };
const webhook = ev => sansReseau(() => muet(() => require('../netlify/functions/stripe-webhook.js').handler(ev)));
const tables = (o = {}) => fausseBase({ trip_bookings: [RESA()], trip_booking_guests: [], event_orders: [], event_tickets: [], event_ticket_reservations: [] }, { reel: true, ...o });

test('webhook : séjour payé avec 2 forfaits → réservation payée et 2 billets ski, une seule fois même si Stripe renvoie', async () => {
  env(); const b = tables(); utiliserBase(b);
  try {
    assert.equal((await webhook(evenement(PAYEE))).statusCode, 200);
    assert.equal(b.tables.trip_bookings[0].payment_status, 'paid');
    assert.equal(b.tables.event_tickets.length, 2);
    assert.ok(b.tables.event_tickets.every(t => t.ticket_id === 'afriskii_ski_pass' && t.holder_email === 'ada1@example.com'));
    assert.equal(b.tables.event_orders.length, 1);
    assert.equal(b.tables.event_orders[0].amount_total, 55000, 'la commande de billets ne compte que les forfaits');
    assert.equal(b.tables.event_orders[0].quantity, 2);
    assert.equal((await webhook(evenement(PAYEE))).statusCode, 200);
    assert.equal(b.tables.event_tickets.length, 2, 'renvoi : pas de doublon');
    assert.equal(b.tables.event_orders.length, 1);
  } finally { nettoyer(); }
});

test('webhook : billets ski non enregistrés → 500, et le renvoi de Stripe les crée', async () => {
  env(); const b = tables({ erreurs: { 'event_tickets:upsert': { message: 'panne' } } }); utiliserBase(b);
  try {
    assert.equal((await webhook(evenement(PAYEE))).statusCode, 500);
    assert.equal(b.tables.trip_bookings[0].payment_status, 'paid', 'le séjour reste enregistré');
    const b2 = fausseBase({ ...b.tables }, { reel: true }); utiliserBase(b2);
    assert.equal((await webhook(evenement(PAYEE))).statusCode, 200);
    assert.equal(b2.tables.event_tickets.length, 2);
  } finally { nettoyer(); }
});

test('webhook : séjour sans forfait → aucune commande de billets', async () => {
  env(); const b = tables(); utiliserBase(b);
  try {
    const s = { ...PAYEE, id: 'cs_sans', metadata: { ...PAYEE.metadata, ski_passes: undefined }, line_items: { data: [SEJOUR, FRAIS] } };
    assert.equal((await webhook(evenement(s))).statusCode, 200);
    assert.equal(b.tables.event_orders.length, 0);
    assert.equal(b.tables.event_tickets.length, 0);
  } finally { nettoyer(); }
});

test('pixel Meta accepté : la réservation de séjour le note sur le paiement (jamais sans accord)', async () => {
  const avec = await reserver({ tripId: 'AS2027', roomType: 'shared', guestCount: 3, guests: [1, 2, 3].map(invite), skiPasses: 0, meta: { accord: true, fbp: 'fb.1.1700000000000.42', page: 'https://makenaevents.com/afriskii' } });
  assert.equal(avec.statusCode, 200, avec.body);
  assert.equal(creees[0].metadata.mk_meta, '1');
  assert.equal(creees[0].metadata.mk_fbp, 'fb.1.1700000000000.42');
  await reserver({ tripId: 'AS2027', roomType: 'shared', guestCount: 3, guests: [1, 2, 3].map(invite), skiPasses: 0 });
  assert.equal(creees[0].metadata.mk_meta, undefined);
});

test('pixel Meta accepté : séjour payé → un seul Purchase vers Meta, montant de ce paiement (acompte + forfaits, pas le total du séjour) ; solde jamais envoyé', async () => {
  env(); process.env.META_CAPI_TOKEN = 'jeton-test'; const b = tables(); utiliserBase(b);
  const vrai = globalThis.fetch, envois = [];
  globalThis.fetch = async (u, o) => { if (String(u).startsWith('https://graph.facebook.com/')) { envois.push(JSON.parse(o.body)); return new Response('{}', { status: 200 }); } return new Response('[]', { status: 200 }); };
  try {
    const s = { ...PAYEE, id: 'cs_ski_meta', payment_intent: 'pi_meta', metadata: { ...PAYEE.metadata, mk_meta: '1' } };
    assert.equal((await muet(() => require('../netlify/functions/stripe-webhook.js').handler(evenement(s)))).statusCode, 200);
    assert.equal(envois.length, 1, 'un seul envoi (pas un second pour les forfaits)');
    const ev = envois[0].data[0];
    assert.equal(ev.event_name, 'Purchase');
    assert.equal(ev.event_id, 'cs_ski_meta');
    assert.equal(ev.custom_data.value, 1189);
    assert.notEqual(ev.custom_data.value, 2550 + 550, 'pas le prix total du séjour');
    assert.equal(ev.custom_data.num_items, 3);
    /* sans accord : rien */
    b.tables.trip_bookings[0].payment_status = 'pending';
    const sans = { ...PAYEE, id: 'cs_ski_sans', payment_intent: 'pi_sans' };
    await muet(() => require('../netlify/functions/stripe-webhook.js').handler(evenement(sans)));
    assert.equal(envois.length, 1);
    /* solde payé plus tard (lien e-mail), même avec accord : rien */
    const solde = { ...PAYEE, id: 'cs_ski_solde', payment_intent: 'pi_solde', amount_total: 190000, metadata: { ...PAYEE.metadata, booking_type: 'trip_balance', mk_meta: '1' } };
    await muet(() => require('../netlify/functions/stripe-webhook.js').handler(evenement(solde)));
    assert.equal(envois.length, 1, 'solde jamais envoyé à Meta');
  } finally { globalThis.fetch = vrai; delete process.env.META_CAPI_TOKEN; nettoyer(); }
});

test('date du solde passée (écran Séjours) : acompte refusé sans rien créer, paiement entier accepté', async () => {
  const as = trips.DEFAUTS_SEJOURS.find(s => s.code === 'AS2027'), corps = { tripId: 'AS2027', roomType: 'shared', guestCount: 1, guests: [invite(1)] };
  const avec = (date, x) => { reglages = { [trips.CLE]: { sejours: [{ ...as, solde_limite: date }] } }; return reserver({ ...corps, ...x }).finally(() => { reglages = {}; }); };
  const r = await avec('2026-08-15');
  assert.equal(r.statusCode, 400, r.body); assert.match(r.body, /Pay in full/); assert.equal(creees.length, 0); assert.equal(base.tables.trip_bookings.length, 0);
  assert.equal((await avec('2026-08-15', { paymentType: 'full' })).statusCode, 200);
  assert.equal((await avec('2026-10-15')).statusCode, 200);
});
