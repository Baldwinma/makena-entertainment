// Argent repris ou rendu avant que la vente soit notée : aucun billet valable ; litige dit à l'équipe ; une seule soirée rendue n'annule pas les autres.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const SESSIONS = {}, rendus = [], fermees = []; let paiement = null;
fauxModule('stripe', function Stripe() {
  return {
    webhooks: { constructEvent: raw => JSON.parse(raw) },
    checkout: { sessions: { retrieve: async id => SESSIONS[id], expire: async id => { fermees.push(id); } } },
    paymentIntents: { retrieve: async () => paiement, update: async () => ({}) },
    refunds: { create: async r => { rendus.push(r); paiement.latest_charge.amount_refunded += r.amount; return { id: 're', status: 'succeeded', amount: r.amount, charge: { refunded: paiement.latest_charge.amount_refunded >= paiement.amount_received } }; } },
  };
});
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const require = createRequire(import.meta.url);
const push = require('../netlify/functions/lib/push.js'), pousses = []; push.prevenir = async (ev, m) => { pousses.push([ev, m]); };
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'wh', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', ADMIN_SESSION_SECRET: 'secret-de-test' });
const mails = []; globalThis.fetch = async u => { if (/resend/.test(String(u))) mails.push(u); return new Response('[]', { status: 200 }); };
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const headers = { authorization: 'Bearer ' + createAdminToken('lea'), 'stripe-signature': 's' };
const muet = async f => { const e = console.error, l = console.log; if (!process.env.DBG) console.error = console.log = () => {}; try { return await f(); } finally { console.error = e; console.log = l; } };
const webhook = (type, object) => muet(() => require('../netlify/functions/stripe-webhook.js').handler({ httpMethod: 'POST', headers, body: JSON.stringify({ type, data: { object } }) }));

test('vente notée en retard, déjà rendue dans Stripe : billets non valables, aucun e-mail', async () => {
  const b = fausseBase({ event_orders: [], event_tickets: [], event_ticket_reservations: [], app_settings: [] }, { reel: true }); utiliserBase(b);
  const session = rendu => ({ id: 'cs_' + rendu, created: 1798800000, payment_status: 'paid', amount_total: 1500, currency: 'eur', metadata: {}, customer_details: { email: 'ana@x.co', name: 'Ana' },
    payment_intent: { id: 'pi_' + rendu, latest_charge: { id: 'ch', refunded: rendu, amount: 1500, amount_refunded: rendu ? 1500 : 0, currency: 'eur' } },
    line_items: { data: [{ description: 'Welcome Party', quantity: 1, amount_subtotal: 1500, amount_total: 1500, price: { product: { metadata: { ticket_id: 'pt27_welcome_party', tier_id: 'tier_1', tier_name: 'GA', tier_amount: '1500' } } } }] } });
  SESSIONS.cs_true = session(true); mails.length = 0;
  assert.equal((await webhook('checkout.session.completed', SESSIONS.cs_true)).statusCode, 200);
  assert.deepEqual(b.tables.event_tickets.map(t => t.status), ['refunded']); assert.equal(mails.length, 0);
  SESSIONS.cs_false = session(false);
  await webhook('checkout.session.completed', SESSIONS.cs_false);
  assert.equal(b.tables.event_tickets.at(-1).status, 'valid');
});

test('séjour : acompte noté en retard et déjà rendu → « refunded », pas de confirmation ; page du solde fermée', async () => {
  const b = fausseBase({ trip_bookings: [{ id: 'b1', booking_ref: 'AS2027-A', trip_id: 'AS2027', room_type: 'private', payment_status: 'pending', price_per_person: 120000, guest_count: 1, deposit_total: 20000, primary_email: 'ana@x.co', balance_stripe_session_id: 'cs_solde' }], app_settings: [] }, { reel: true }); utiliserBase(b);
  SESSIONS.cs_t = { id: 'cs_t', payment_status: 'paid', amount_total: 20000, currency: 'usd', metadata: { booking_type: 'trip', booking_id: 'b1', booking_ref: 'AS2027-A' }, payment_intent: { id: 'pi_t', latest_charge: { id: 'ch', refunded: true, amount: 20000, amount_refunded: 20000, currency: 'usd' } }, line_items: { data: [] } };
  mails.length = 0; fermees.length = 0;
  assert.equal((await webhook('checkout.session.completed', SESSIONS.cs_t)).statusCode, 200);
  assert.equal(b.tables.trip_bookings[0].payment_status, 'refunded'); assert.equal(mails.length, 0); assert.deepEqual(fermees, ['cs_solde']);
  /* écriture du remboursement coupée la première fois : le renvoi de Stripe la finit */
  b.tables.trip_bookings[0].payment_status = 'paid';
  await webhook('checkout.session.completed', SESSIONS.cs_t); assert.equal(b.tables.trip_bookings[0].payment_status, 'refunded');
});

const commande = () => { const b = fausseBase({ event_orders: [{ id: 'o1', stripe_session_id: 'cs_1', stripe_payment_intent_id: 'pi_1', event_name: 'Welcome Party, Festival Kick-Off', amount_total: 5000, payment_status: 'paid' }],
  event_tickets: ['pt27_welcome_party', 'pt27_kick_off'].map((ticket_id, i) => ({ order_id: 'o1', ticket_code: 'T' + i, ticket_id, event_name: 'x' + i, ticket_tier_amount: 5000, status: 'valid' })), event_ticket_reservations: [], trip_bookings: [], app_settings: [] }, { reel: true }); utiliserBase(b); return b; };
test('litige : équipe prévenue à l’ouverture ; perdu → billets annulés ; gagné → rien ne change', async () => {
  const b = commande(), d = { id: 'dp_1', amount: 5000, currency: 'eur', payment_intent: 'pi_1' }; pousses.length = 0;
  await webhook('charge.dispute.created', { ...d, status: 'needs_response' });
  await webhook('charge.dispute.closed', { ...d, status: 'won' });
  assert.ok(b.tables.event_tickets.every(t => t.status === 'valid'));
  assert.equal((await webhook('charge.dispute.closed', { ...d, status: 'lost' })).statusCode, 200);
  assert.ok(b.tables.event_tickets.every(t => t.status === 'refunded'));
  assert.deepEqual(pousses.map(([e, m]) => [e, m.fr.titre.split(' : ')[0]]), [['probleme', 'Paiement contesté'], ['probleme', 'Litige terminé'], ['probleme', 'Litige perdu']]);
});

test('payée en plusieurs fois : rendre une soirée ne vide jamais le premier paiement tant que les autres tiennent', async () => {
  const b = commande(); paiement = { id: 'pi_1', amount_received: 5000, metadata: { fp_plan: 'x' }, latest_charge: { amount_refunded: 4999 } };
  const rendre = corps => muet(() => require('../netlify/functions/admin-issue-refund.js').handler({ httpMethod: 'POST', headers, body: JSON.stringify({ paymentIntentId: 'pi_1', ...corps }) }));
  const r = await rendre({ amount: 1, ticketId: 'pt27_welcome_party' });
  assert.equal(r.statusCode, 409); assert.equal(JSON.parse(r.body).dejaRembourse, undefined); assert.equal(rendus.length, 0);
  assert.ok(b.tables.event_tickets.every(t => t.status === 'valid'));
  b.tables.event_tickets[1].status = 'refunded'; /* plus rien d'autre de valable : permis */
  assert.equal((await rendre({ amount: 1, ticketId: 'pt27_welcome_party' })).statusCode, 200);
});

test('litige perdu sur un paiement suivant d’un plan, ou sur un séjour : les bons billets, la bonne réservation', async () => {
  const b = commande(); b.tables.trip_bookings = [{ id: 'b1', booking_ref: 'AS2027-A', payment_status: 'paid', stripe_payment_intent_id: 'pi_sej', price_per_person: 120000, guest_count: 1, deposit_total: 20000 }];
  paiement = { id: 'pi_suite', amount_received: 5000, metadata: { fp_parent: 'pi_1' } };
  await webhook('charge.dispute.closed', { id: 'dp_2', amount: 5000, currency: 'eur', payment_intent: 'pi_suite', status: 'lost' });
  assert.ok(b.tables.event_tickets.every(t => t.status === 'refunded'));
  paiement = { id: 'pi_sej', amount_received: 20000, metadata: {} }; pousses.length = 0;
  await webhook('charge.dispute.closed', { id: 'dp_3', amount: 20000, currency: 'usd', payment_intent: 'pi_sej', status: 'lost' });
  assert.equal(b.tables.trip_bookings[0].payment_status, 'refunded'); assert.match(pousses[0][1].fr.texte, /séjour/);
});
