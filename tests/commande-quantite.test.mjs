// Page de paiement réussi : le nombre de billets affiché ne compte jamais la ligne « Processing fee » de Stripe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

let SESSION;
fauxModule('stripe', function Stripe() { return { checkout: { sessions: { retrieve: async () => SESSION } } }; });
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr'), toDataURL: async () => 'data:' });
const require = createRequire(import.meta.url);

const ligne = (description, quantity, ticketId) => ({ description, quantity, amount_subtotal: 1500 * quantity, amount_total: 1500 * quantity, price: { unit_amount: 1500, product: { name: description, metadata: ticketId ? { ticket_id: ticketId } : {} } } });

async function commande(stockage) {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk_test', SUPABASE_URL: stockage ? 'https://base.test' : '', SUPABASE_SERVICE_ROLE_KEY: stockage ? 'cle' : '' });
  utiliserBase(fausseBase({ event_orders: [], event_tickets: [], app_settings: [], ambassador_sales: [] }));
  SESSION = { id: 'cs_test_QTE' + (stockage ? 'S' : 'F'), payment_status: 'paid', created: 1760000000, amount_total: 3335, currency: 'eur', metadata: {},
    customer_details: { email: 'ada@example.com', name: 'Ada' },
    line_items: { data: [ligne('Welcome Party', 2, 'pt27_welcome_party'), ligne('Processing fee', 1)] } };
  const l = console.log, e = console.error; console.log = () => {}; console.error = () => {};
  try {
    const r = await require('../netlify/functions/get-checkout-session.js').handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { session_id: SESSION.id } });
    return { statut: r.statusCode, corps: JSON.parse(r.body) };
  } finally { console.log = l; console.error = e; }
}

for (const stockage of [true, false]) {
  test(`2 billets achetés + frais de paiement : « Tickets » vaut 2 et 2 billets sont montrés (${stockage ? 'billets enregistrés' : 'sans base'})`, async () => {
    const { statut, corps } = await commande(stockage);
    assert.equal(statut, 200);
    assert.equal(corps.order.quantity, 2);
    assert.equal(corps.tickets.length, 2);
    assert.ok(corps.tickets.every(t => !/processing fee/i.test(t.eventName || '')));
  });
}
