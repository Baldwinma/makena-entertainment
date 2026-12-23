// Corrections demandées : commandes de pass partielles limitées aux pass qui incluent la soirée ;
// deux scans simultanés du même billet : 409 « déjà scanné », pas 500.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
fauxModule('stripe', function Stripe() {
  return { paymentIntents: { retrieve: async () => ({ amount: 1, amount_received: 1, latest_charge: { amount_refunded: 0 } }) } };
});

const env = () => { process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle'; process.env.STRIPE_SECRET_KEY = 'sk_test'; };
const nettoyer = () => { delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; delete process.env.STRIPE_SECRET_KEY; };
const cmd = (id, event_name, amount_total) => ({ id, event_name, amount_total, payment_status: 'paid', stripe_payment_intent_id: 'pi_' + id });
const COMMANDES = [
  cmd('full', 'AfroPlusFest DC - Full Fest Pass', 18000),
  cmd('party', 'AfroPlusFest DC - Party Pass', 11900),
  cmd('direct-boat', 'AfroPlusFest DC - All White Boat Party', 8000),
];

async function commandes(eventId) {
  env();
  utiliserBase(fausseBase({ event_orders: COMMANDES.map(c => ({ ...c })) }));
  const vrai = globalThis.fetch;
  globalThis.fetch = async () => new Response('[]', { status: 200 });
  try {
    const { handler } = require('../netlify/functions/admin-event-orders.js');
    const r = await handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, queryStringParameters: { eventId } });
    assert.equal(r.statusCode, 200, r.body);
    return JSON.parse(r.body);
  } finally { globalThis.fetch = vrai; nettoyer(); }
}

test('soirée du Party Pass : seuls les pass qui l’incluent apparaissent, avec leur part', async () => {
  const r = await commandes('dc_welcome_party');
  const pass = r.partialRefundOrders.map(o => o.packageName).sort();
  assert.deepEqual(pass, ['AfroPlusFest DC - Full Fest Pass', 'AfroPlusFest DC - Party Pass']);
  const party = r.partialRefundOrders.find(o => o.id === 'party');
  assert.equal(party.refundAmount, Math.round(11900 / 8));
  const full = r.partialRefundOrders.find(o => o.id === 'full');
  assert.equal(full.refundAmount, Math.round(18000 / 9));
});

test('soirée bateau : le Party Pass (sans bateau) n’apparaît pas, le Full Fest garde son montant fixé', async () => {
  const r = await commandes('dc_all_white_boat_party');
  assert.deepEqual(r.partialRefundOrders.map(o => o.id), ['full']);
  assert.equal(r.partialRefundOrders[0].refundAmount, 7500);
  assert.deepEqual(r.fullRefundOrders.map(o => o.id), ['direct-boat']);
});

test('soirée hors pass : aucune commande partielle', async () => {
  const r = await commandes('dc_trio_pass');
  assert.deepEqual(r.partialRefundOrders, []);
});

test('deux scans simultanés : le second reçoit 409 « déjà scanné », pas 500', async () => {
  env();
  const billet = { ticket_code: 'ABC123', event_name: 'Soirée', status: 'valid', checked_in: false };
  const b = fausseBase({ event_tickets: [billet] });
  const from = b.from;
  b.from = nom => {
    const c = from(nom);
    const maj = c.update;
    c.update = v => { billet.checked_in = true; return maj(v); }; // l’autre scan passe juste avant
    return c;
  };
  utiliserBase(b);
  try {
    const { handler } = require('../netlify/functions/check-in-ticket.js');
    const r = await handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify({ ticket: 'abc123' }) });
    assert.equal(r.statusCode, 409, r.body);
    assert.equal(JSON.parse(r.body).status, 'already_checked_in');
  } finally { nettoyer(); }
});
