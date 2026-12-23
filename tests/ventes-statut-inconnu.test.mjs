// Ventes d'une soirée : Stripe interrogé 5 commandes à la fois au plus ; si Stripe ne répond pas pour une commande,
// son remboursé est « inconnu » (jamais 0) et l'écran affiche « ? » sans bouton Rembourser pour elle.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
let enCours = 0, maxi = 0;
fauxModule('stripe', function Stripe() {
  return { paymentIntents: { retrieve: async id => {
    enCours++; maxi = Math.max(maxi, enCours);
    await new Promise(r => setTimeout(r, 20));
    enCours--;
    if (id === 'pi_panne') throw new Error('Stripe indisponible');
    return { amount: 8000, amount_received: 8000, latest_charge: { amount_refunded: 0 } };
  } } };
});

test('serveur : 5 appels Stripe à la fois au plus ; panne Stripe = remboursé inconnu, pas 0', async () => {
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle'; process.env.STRIPE_SECRET_KEY = 'sk_test';
  const cmds = Array.from({ length: 12 }, (_, i) => ({ id: 'c' + i, event_name: 'AfroPlusFest DC - All White Boat Party', amount_total: 8000, payment_status: 'paid', stripe_payment_intent_id: i === 3 ? 'pi_panne' : 'pi_' + i }));
  utiliserBase(fausseBase({ event_orders: cmds }));
  const vrai = globalThis.fetch;
  globalThis.fetch = async () => new Response('[]', { status: 200 });
  try {
    const { handler } = require('../netlify/functions/admin-event-orders.js');
    const r = await handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, queryStringParameters: { eventId: 'dc_all_white_boat_party' } });
    assert.equal(r.statusCode, 200, r.body);
    const { fullRefundOrders } = JSON.parse(r.body);
    assert.equal(fullRefundOrders.length, 12);
    assert.ok(maxi <= 5, `au plus 5 appels Stripe simultanés (vu ${maxi})`);
    const panne = fullRefundOrders.find(o => o.id === 'c3');
    assert.equal(panne.amountRefunded, null);
    assert.equal(panne.refundStatusUnknown, true);
    assert.equal(fullRefundOrders.find(o => o.id === 'c0').amountRefunded, 0);
    assert.equal(fullRefundOrders.find(o => o.id === 'c0').refundStatusUnknown, undefined);
  } finally { globalThis.fetch = vrai; }
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });

test('écran Ventes : remboursé inconnu affiché « ? », pas de bouton Rembourser pour cette commande', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: {
    '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [{ id: 'dc_all_white_boat_party', name: 'DC - Boat Party', date: 'September 5, 2026' }] })),
    '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json(200, { eventName: 'DC - Boat Party', partialRefundOrders: [], fullRefundOrders: [
      { id: 'ok', stripe_payment_intent_id: 'pi_1', customer_name: 'Ama', customer_email: 'a@x.com', amount_total: 8000, quantity: 1, refundType: 'full', refundAmount: 8000, amountRefunded: 0 },
      { id: 'inc', stripe_payment_intent_id: 'pi_2', customer_name: 'Kojo', customer_email: 'k@x.com', amount_total: 8000, quantity: 1, refundType: 'full', refundAmount: 8000, amountRefunded: null, refundStatusUnknown: true }] })),
    '**/.netlify/functions/admin-event-blast*': r => r.fulfill(json(200, { buyers: [] })),
  } });
  await p.goto(srv.url + '/admin#/ventes');
  await p.waitForSelector('#ve-soiree option[value="dc_all_white_boat_party"]', { state: 'attached' });
  await p.selectOption('#ve-soiree', 'dc_all_white_boat_party');
  await p.waitForSelector('[data-commande="inc"]');
  assert.equal(await p.locator('[data-ve-rembourser="ok"]').count(), 1);
  assert.equal(await p.locator('[data-ve-rembourser="inc"]').count(), 0, 'pas de bouton tant que le remboursé est inconnu');
  assert.match(await p.textContent('[data-commande="inc"]'), /\?/);
  assert.match(await p.textContent('[data-commande="inc"]'), /Stripe/);
  await p.close();
});
