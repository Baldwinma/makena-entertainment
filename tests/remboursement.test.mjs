// Remboursement : les billets remboursés ne sont plus valables, et ne le redeviennent jamais
// (avant : Stripe remboursait mais les billets restaient « valid », et chaque renvoi du webhook les remettait à « valid »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const remboursements = [];
let chargeRemboursee = true;
fauxModule('stripe', function Stripe() {
  return {
    webhooks: { constructEvent: raw => JSON.parse(raw) },
    /* paiement ordinaire, sans paiement en plusieurs fois */
    paymentIntents: { retrieve: async id => ({ id, metadata: {}, amount_received: 5000, latest_charge: { amount_refunded: 0 } }) },
    refunds: { create: async r => { remboursements.push(r); return { id: 're_1', status: 'succeeded', amount: r.amount, charge: { refunded: chargeRemboursee } }; } },
  };
});
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const require = createRequire(import.meta.url);
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');

const env = () => Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'wh', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', ADMIN_SESSION_SECRET: 'secret-de-test-assez-long', ADMIN_USERNAME: 'lea', ADMIN_PASSWORD: 'mot-de-passe-long' });
const muet = async f => { const e = console.error, l = console.log; console.error = () => {}; console.log = () => {}; try { return await f(); } finally { console.error = e; console.log = l; } };
const donnees = () => ({
  event_orders: [{ id: 'o1', stripe_session_id: 'cs_1', stripe_payment_intent_id: 'pi_1', amount_total: 5000 }, { id: 'o2', stripe_session_id: 'cs_2', stripe_payment_intent_id: 'pi_2', amount_total: 5000 }],
  event_tickets: [
    { ticket_code: 'A1', order_id: 'o1', ticket_id: 'dc_welcome_party', event_name: 'Welcome Party', status: 'valid' },
    { ticket_code: 'A2', order_id: 'o1', ticket_id: 'dc_rnb_day_party', event_name: 'RnB Day Party', status: 'valid' },
    { ticket_code: 'B1', order_id: 'o2', ticket_id: 'dc_welcome_party', event_name: 'Welcome Party', status: 'valid' },
  ],
  event_ticket_reservations: [{ stripe_session_id: 'cs_1', ticket_id: 'dc_welcome_party', status: 'paid' }, { stripe_session_id: 'cs_2', ticket_id: 'dc_welcome_party', status: 'paid' }],
  app_settings: [],
});
const rembourser = corps => muet(() => require('../netlify/functions/admin-issue-refund.js').handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify(corps) }));
const statuts = base => Object.fromEntries(base.tables.event_tickets.map(t => [t.ticket_code, t.status]));

test('remboursement total depuis l’admin : tous les billets de la commande sont annulés, pas ceux des autres', async () => {
  env(); chargeRemboursee = true; const base = fausseBase(donnees()); utiliserBase(base);
  const r = await rembourser({ paymentIntentId: 'pi_1', amount: 5000 });
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual(statuts(base), { A1: 'refunded', A2: 'refunded', B1: 'valid' });
  assert.equal(base.tables.event_ticket_reservations[0].status, 'refunded');
  assert.equal(base.tables.event_ticket_reservations[1].status, 'paid');
  assert.equal(JSON.parse(r.body).ticketsCancelled, 2);
});

test('remboursement partiel pour une soirée annulée : seuls les billets de cette soirée sont annulés', async () => {
  env(); chargeRemboursee = false; const base = fausseBase(donnees()); utiliserBase(base);
  const r = await rembourser({ paymentIntentId: 'pi_1', amount: 2500, ticketId: 'dc_welcome_party' });
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual(statuts(base), { A1: 'refunded', A2: 'valid', B1: 'valid' });
  assert.equal(base.tables.event_ticket_reservations[0].status, 'paid');
});

test('remboursement partiel sans soirée précisée : aucun billet annulé', async () => {
  env(); chargeRemboursee = false; const base = fausseBase(donnees()); utiliserBase(base);
  const r = await rembourser({ paymentIntentId: 'pi_1', amount: 1000 });
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual(statuts(base), { A1: 'valid', A2: 'valid', B1: 'valid' });
});

test('remboursement fait dans Stripe (charge.refunded) : billets annulés ; remboursement partiel : rien', async () => {
  env(); const base = fausseBase(donnees()); utiliserBase(base);
  const ev = charge => ({ httpMethod: 'POST', headers: { 'stripe-signature': 's' }, body: JSON.stringify({ type: 'charge.refunded', data: { object: charge } }) });
  const webhook = e => muet(() => require('../netlify/functions/stripe-webhook.js').handler(e));
  let r = await webhook(ev({ id: 'ch_1', payment_intent: 'pi_1', refunded: false, amount_refunded: 1000 }));
  assert.equal(r.statusCode, 200);
  assert.deepEqual(statuts(base), { A1: 'valid', A2: 'valid', B1: 'valid' });
  r = await webhook(ev({ id: 'ch_1', payment_intent: 'pi_1', refunded: true, amount_refunded: 5000 }));
  assert.equal(r.statusCode, 200);
  assert.deepEqual(statuts(base), { A1: 'refunded', A2: 'refunded', B1: 'valid' });
});

test('charge.refunded : base en panne → 500 pour que Stripe réessaie', async () => {
  env(); utiliserBase(fausseBase(donnees(), { erreurs: { 'event_tickets:update': { message: 'panne' } } }));
  const r = await muet(() => require('../netlify/functions/stripe-webhook.js').handler({ httpMethod: 'POST', headers: { 'stripe-signature': 's' }, body: JSON.stringify({ type: 'charge.refunded', data: { object: { payment_intent: 'pi_1', refunded: true } } }) }));
  assert.equal(r.statusCode, 500);
});

test('billet remboursé : un renvoi du webhook ou la page de succès ne le rend pas de nouveau valable', async () => {
  env();
  const { buildTicketCode, saveTicketsToSupabase } = require('../netlify/functions/lib/process-checkout-session.js');
  const s = { id: 'cs_test_ABCDEFGH12345678', created: 1760000000, amount_total: 5000, currency: 'usd', payment_status: 'paid', customer_details: { name: 'Ama', email: 'ama@example.com' }, metadata: {} };
  const lignes = [{ description: 'Billet', quantity: 2, amount_subtotal: 5000, price: { product: { metadata: { ticket_id: 'dc_welcome_party', tier_id: 'tier_1' } } } }];
  const base = fausseBase({ event_orders: [], event_tickets: [{ ticket_code: buildTicketCode(s.id, 0), status: 'refunded' }], event_ticket_reservations: [{ stripe_session_id: s.id, status: 'refunded' }] }, { reel: true }); utiliserBase(base);
  await muet(() => saveTicketsToSupabase(s, lignes));
  const meme = base.tables.event_tickets.filter(t => t.ticket_code === buildTicketCode(s.id, 0));
  assert.deepEqual(meme.map(t => t.status), ['refunded']);
  assert.equal(base.tables.event_tickets.filter(t => t.status === 'valid').length, 1, 'l’autre billet, jamais remboursé, est bien créé');
  assert.equal(base.tables.event_ticket_reservations[0].status, 'refunded');
});
