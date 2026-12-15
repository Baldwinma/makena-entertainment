// La page de confirmation de commande ne transforme jamais un paiement de séjour en billets de soirée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

let SESSION;
fauxModule('stripe', function Stripe() { return { checkout: { sessions: { retrieve: async () => SESSION } } }; });
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr'), toDataURL: async () => 'data:' });
const require = createRequire(import.meta.url);

for (const type of ['trip', 'trip_balance']) {
  test(`session de séjour (${type}) : refusée, aucun billet créé`, async () => {
    Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk_test', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
    const base = fausseBase({ event_orders: [], event_tickets: [], app_settings: [] }); utiliserBase(base);
    SESSION = { id: 'cs_test_TRIP', payment_status: 'paid', created: 1760000000, amount_total: 40000, currency: 'usd', metadata: { booking_type: type, booking_id: 'b1' },
      customer_details: { email: 'ada@example.com', name: 'Ada' }, line_items: { data: [{ description: 'Deposit', quantity: 2, amount_subtotal: 40000, price: { product: { metadata: {} } } }] } };
    const l = console.log; console.log = () => {};
    let r; try { r = await require('../netlify/functions/get-checkout-session.js').handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { session_id: SESSION.id } }); } finally { console.log = l; }
    assert.equal(r.statusCode, 404);
    assert.equal(base.tables.event_tickets.length, 0);
    assert.equal(base.tables.event_orders.length, 0);
  });
}
