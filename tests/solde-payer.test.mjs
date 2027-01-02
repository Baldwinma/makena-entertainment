// « Pay my balance » : lien signé, rien créé à l'ouverture, jamais deux paiements ouverts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase } from './aide-fonctions.mjs';
const require = createRequire(import.meta.url);
const { traiter } = require('../netlify/functions/solde-payer.js');
const { lienSolde } = require('../netlify/functions/lib/solde-sejour.js');
const ENV = { UNSUBSCRIBE_SECRET: 'secret-de-test-assez-long-123', STRIPE_SECRET_KEY: 'sk_test_x', SITE_URL: 'https://makenaevents.com' };
const RESA = { id: 'b1', booking_ref: 'AS2027-AB', trip_id: 'AS2027', room_type: 'private', primary_email: 'ana@x.co', payment_status: 'paid', price_per_person: 120000, guest_count: 1, deposit_total: 20000, balance_paid_total: 0 };
const q = Object.fromEntries(new URL(lienSolde('AS2027-AB', 'https://makenaevents.com', ENV)).searchParams);
function ouvrir(resa = {}, ouverte = null, expire = async () => {}) {
  const base = fausseBase({ trip_bookings: [{ ...RESA, ...resa }] }), crees = [], fermees = [];
  const stripe = { checkout: { sessions: { create: async c => { crees.push(c); return { id: 'cs_neuf', url: 'https://checkout.stripe.com/neuf' }; }, retrieve: async () => ouverte, expire: async id => { fermees.push(id); return expire(); } } } };
  return { crees, fermees, base, aller: (httpMethod, params = q) => traiter({ httpMethod, headers: {}, queryStringParameters: params }, { env: ENV, getSupabase: () => base, stripe, charger: async () => {}, maintenant: Date.parse('2027-01-10') }) };
}
test('ouvrir le lien montre la somme sans rien créer ; le bouton ouvre Stripe', async () => {
  const o = ouvrir(), g = await o.aller('GET');
  assert.equal(g.statusCode, 200); assert.match(g.body, /Your balance: \$1,000/); assert.equal(o.crees.length, 0); assert.doesNotMatch(g.body, /ana@/);
  const p = await o.aller('POST'); assert.equal(p.statusCode, 303); assert.equal(p.headers.Location, 'https://checkout.stripe.com/neuf');
  assert.equal(o.crees[0].line_items[0].price_data.unit_amount, 100000); assert.deepEqual(o.crees[0].metadata, { booking_type: 'trip_balance', booking_id: 'b1', booking_ref: 'AS2027-AB' });
  assert.equal(o.base.tables.trip_bookings[0].balance_stripe_session_id, 'cs_neuf');
});
test('signature fausse, autre réservation, déjà payé, séjour fini : aucun paiement', async () => {
  const o = ouvrir();
  assert.equal((await o.aller('POST', { ...q, s: 'faux' })).statusCode, 400); assert.equal((await o.aller('POST', { ...q, ref: 'AS2027-ZZ' })).statusCode, 400);
  for (const x of [{ balance_payment_status: 'paid' }, { balance_paid_total: 100000 }, { payment_status: 'pending' }]) { const f = ouvrir(x); assert.equal((await f.aller('POST')).statusCode, 200); assert.equal(f.crees.length, 0); }
  const fini = ouvrir({ trip_id: 'PC2026' }); assert.equal((await fini.aller('POST')).statusCode, 410);
});
test('jamais deux paiements : même somme reprise, autre somme fermée, payée pas encore comptée, fermeture refusée', async () => {
  const s = { balance_stripe_session_id: 'cs_1' };
  const a = ouvrir(s, { id: 'cs_1', status: 'open', amount_total: 100000, url: 'https://checkout.stripe.com/un' }); assert.equal((await a.aller('POST')).headers.Location, 'https://checkout.stripe.com/un'); assert.equal(a.crees.length, 0);
  const b = ouvrir(s, { id: 'cs_1', status: 'open', amount_total: 5000, url: 'x' }); await b.aller('POST'); assert.deepEqual([b.fermees, b.crees.length], [['cs_1'], 1]);
  const c = ouvrir(s, { id: 'cs_1', status: 'complete', payment_status: 'paid', payment_intent: 'pi_1' }), r = await c.aller('POST'); assert.match(r.body, /We got your payment/); assert.equal(c.crees.length, 0);
  const d = ouvrir({ ...s, balance_paid_total: 5000, balance_stripe_payment_intent_id: 'pi_1' }, { id: 'cs_1', status: 'complete', payment_status: 'paid', payment_intent: 'pi_1' }); await d.aller('POST'); assert.equal(d.crees[0].line_items[0].price_data.unit_amount, 95000);
  const e = ouvrir(s, { id: 'cs_1', status: 'open', amount_total: 5000 }, async () => { throw new Error('already completed'); }); assert.equal((await e.aller('POST')).statusCode, 503); assert.equal(e.crees.length, 0);
});
test('prélèvement bancaire en cours : pas de second paiement ; échoué : on peut repayer ; séjour introuvable : payable, jamais « fini »', async () => {
  const s = { balance_stripe_session_id: 'cs_1' }, attente = status => ({ id: 'cs_1', status: 'complete', payment_status: 'unpaid', payment_intent: { id: 'pi_1', status } });
  const a = ouvrir(s, attente('processing')); assert.match((await a.aller('POST')).body, /We got your payment/); assert.equal(a.crees.length, 0);
  const b = ouvrir(s, attente('requires_payment_method')); await b.aller('POST'); assert.equal(b.crees.length, 1);
  const c = ouvrir({ trip_id: 'PARTI' }); assert.equal((await c.aller('GET')).statusCode, 200); assert.equal((await c.aller('POST')).statusCode, 303);
});
