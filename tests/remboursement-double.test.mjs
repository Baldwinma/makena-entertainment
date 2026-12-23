// Remboursements : le déjà remboursé vient du paiement Stripe (latest_charge.amount_refunded), jamais d'un champ absent.
// Avant, l'admin affichait 0 remboursé après rechargement et laissait rembourser deux fois la même part.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

let deja = 0, recu = 8000, sansPaiement = false;
const faits = [], lectures = [];
fauxModule('stripe', function Stripe() {
  return {
    /* forme réelle de Stripe : aucun « amount_refunded » sur le PaymentIntent, latest_charge en objet seulement si demandé */
    paymentIntents: { retrieve: async (id, o) => { lectures.push(o); return { id, amount: recu, amount_received: recu, metadata: {}, latest_charge: sansPaiement ? null : o?.expand?.includes('latest_charge') ? { id: 'ch', amount_refunded: deja } : 'ch' }; } },
    refunds: { create: async (r, o) => { faits.push({ ...r, cle: o?.idempotencyKey }); deja += r.amount; return { id: 're_' + faits.length, status: 'succeeded', amount: r.amount, charge: { refunded: deja >= recu } }; } },
  };
});
const require = createRequire(import.meta.url);
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', ADMIN_SESSION_SECRET: 'secret-de-test' });
globalThis.fetch = async () => new Response('[]', { status: 200 });
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const headers = { authorization: 'Bearer ' + createAdminToken('lea') };
const muet = async f => { const e = console.error; console.error = () => {}; try { return await f(); } finally { console.error = e; } };
const rembourser = corps => muet(() => require('../netlify/functions/admin-issue-refund.js').handler({ httpMethod: 'POST', headers, body: JSON.stringify(corps) }));
const commandes = () => muet(() => require('../netlify/functions/admin-event-orders.js').handler({ httpMethod: 'GET', headers, queryStringParameters: { eventId: 'dc_all_white_boat_party' } }));
function depart(erreurs) {
  deja = 0; recu = 8000; sansPaiement = false; faits.length = 0; lectures.length = 0;
  const base = fausseBase({ event_orders: [{ id: 'o1', event_name: 'AfroPlusFest DC - All White Boat Party', payment_status: 'paid', amount_total: 8000, stripe_payment_intent_id: 'pi_1' }], event_tickets: [], event_ticket_reservations: [], app_settings: [] }, { erreurs });
  utiliserBase(base); return base;
}

test('après un remboursement partiel, la commande rechargée montre ce qui a déjà été rendu et par qui', async () => {
  depart();
  const fait = await rembourser({ paymentIntentId: 'pi_1', amount: 3000, deja: 0 });
  assert.equal(fait.statusCode, 200);
  assert.deepEqual([JSON.parse(fait.body).trace.par, JSON.parse(fait.body).trace.montant], ['lea', 3000], 'la trace revient avec la réponse');
  const r = await commandes();
  assert.equal(r.statusCode, 200, r.body);
  const [o] = JSON.parse(r.body).fullRefundOrders;
  assert.equal(o.amountRefunded, 3000);
  assert.deepEqual(o.remboursements.map(x => [x.par, x.montant]), [['lea', 3000]]);
  assert.ok(o.remboursements[0].le);
});

test('écran pas à jour (déjà remboursé ailleurs) : refus 409, rien n’est envoyé à Stripe', async () => {
  depart(); deja = 3000;
  const r = await rembourser({ paymentIntentId: 'pi_1', amount: 3000, deja: 0 });
  assert.equal(r.statusCode, 409);
  assert.equal(JSON.parse(r.body).dejaRembourse, 3000);
  assert.equal(faits.length, 0);
});

test('plus que le reste payé : refus ; déjà remboursé illisible : refus, jamais compté comme 0', async () => {
  depart(); deja = 6000;
  assert.equal((await rembourser({ paymentIntentId: 'pi_1', amount: 3000 })).statusCode, 400);
  sansPaiement = true;
  assert.equal((await rembourser({ paymentIntentId: 'pi_1', amount: 100 })).statusCode, 503);
  assert.equal(JSON.parse((await commandes()).body).fullRefundOrders[0].amountRefunded, null);
  assert.equal(faits.length, 0);
});

test('double clic : la même opération part avec la même clé Stripe ; clé mal formée refusée', async () => {
  depart();
  await rembourser({ paymentIntentId: 'pi_1', amount: 1000, operation: '0b9f7f0e-1111-4222-8333-444455556666' });
  assert.equal(faits[0].cle, 'remb-pi_1-0b9f7f0e-1111-4222-8333-444455556666');
  assert.equal((await rembourser({ paymentIntentId: 'pi_1', amount: 1000, operation: 'x y' })).statusCode, 400);
  assert.equal(faits.length, 1);
});

test('trace impossible à écrire : le remboursement reste fait et l’admin est prévenu', async () => {
  depart({ 'app_settings:upsert': { message: 'panne' } });
  const r = await rembourser({ paymentIntentId: 'pi_1', amount: 1000 });
  assert.equal(r.statusCode, 200);
  assert.match(JSON.parse(r.body).warning, /history/);
});
