// Admin « une soirée » : les commandes 3X Access / Elite qui ont choisi cette soirée apparaissent, avec la part de la soirée.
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

const P3 = '3X Access Pass · Portimao 2027', P5 = 'Elite Pass · Portimao 2027';
const cmd = (id, event_name, amount_total, quantity = 1) => ({ id, event_name, amount_total, quantity, payment_status: 'paid', stripe_payment_intent_id: 'pi_' + id });
const billet = (order_id, ticket_id) => ({ order_id, ticket_id });

async function commandes(eventId) {
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle'; process.env.STRIPE_SECRET_KEY = 'sk_test';
  utiliserBase(fausseBase({
    event_orders: [cmd('a', P3, 12000), cmd('b', P3, 12000), cmd('c', P5, 40000, 2)],
    event_tickets: [
      billet('a', 'pt27_closing_night'), billet('a', 'pt27_welcome_party'), billet('a', 'pt27_sunday_funday'),
      billet('b', 'pt27_welcome_party'), billet('b', 'pt27_sunday_funday'), billet('b', 'pt27_afro_brunch'),
      ...Array.from({ length: 2 }, () => billet('c', 'pt27_closing_night')), ...Array.from({ length: 8 }, () => billet('c', 'pt27_welcome_party')),
    ],
  }));
  const vrai = globalThis.fetch;
  globalThis.fetch = async () => new Response('[]', { status: 200 });
  try {
    const { handler } = require('../netlify/functions/admin-event-orders.js');
    const r = await handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, queryStringParameters: { eventId } });
    assert.equal(r.statusCode, 200, r.body);
    return JSON.parse(r.body);
  } finally { globalThis.fetch = vrai; }
}

test('Closing Night : seuls les pass au choix qui l’ont choisie, part = prix ÷ (soirées × quantité) × billets de la soirée', async () => {
  const r = await commandes('pt27_closing_night');
  const parId = Object.fromEntries(r.partialRefundOrders.map(o => [o.id, o]));
  assert.deepEqual(Object.keys(parId).sort(), ['a', 'c'], 'la commande b n’a pas choisi Closing Night');
  assert.equal(parId.a.refundAmount, 4000);
  assert.equal(parId.c.refundAmount, 8000);
  assert.equal(parId.a.packageName, '3X Access Pass', 'nom du pass tel que sur le site (packages de la destination)');
});
