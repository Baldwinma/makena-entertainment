// Ventes de l'admin : une soirée, un pass ou une release renommés s'affichent sous leur nom actuel
// (les commandes gardent l'ancien nom en base, c'est la clé).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
/* faux modules (base, Stripe) avant tout chargement des fonctions */
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';
const req = createRequire(import.meta.url);
const { normaliser } = req('../netlify/functions/lib/ventes-tableau.js');
const { resumer } = req('../netlify/functions/admin-sales-summary.js');

const definitions = [
  { id: 'w', name: 'Welcome Party', date: 'June 5, 2027', currency: 'eur', tiers: [{ id: 'w-ga', name: 'Early Bird', amount: 5000 }] },
  { id: 'p3', name: 'VIP Pass', date: 'June 5, 2027', currency: 'eur', tiers: [{ id: 'p3-1', name: 'Phase 1', amount: 12000 }], includedEventIds: ['w'] },
];
const noms = new Map([['w', 'Sunset Welcome'], ['p3', 'Royal Pass']]);

test('tableau des ventes : soirée, pass et release au nom actuel', () => {
  const d = normaliser({ definitions, noms,
    commandes: [{ id: 'o1', amount_total: 5000, currency: 'eur', quantity: 1, event_name: 'Welcome Party' },
      { id: 'o2', amount_total: 12000, currency: 'eur', quantity: 1, event_name: 'VIP Pass' }],
    billets: [{ order_id: 'o1', ticket_id: 'w', ticket_tier_id: 'w-ga', ticket_tier_name: 'GA' },
      { order_id: 'o2', ticket_id: 'w', ticket_tier_id: 'p3-1', ticket_tier_name: 'Phase 1' }] });
  assert.deepEqual(d.evenements.map(e => e.nom), ['Sunset Welcome', 'Royal Pass']);
  assert.equal(d.commandes[0].soiree, 'Sunset Welcome');
  assert.equal(d.commandes[0].evenement, 'w');
  assert.deepEqual(d.commandes[0].releases, [{ nom: 'Early Bird', n: 1 }]);
  assert.equal(d.commandes[1].soiree, 'Royal Pass');
  assert.equal(d.commandes[1].soirees[0].nom, 'Sunset Welcome');
});

test('résumé des ventes : classement et dernières commandes au nom actuel', () => {
  const r = resumer([{ id: 'o1', amount_total: 5000, quantity: 1, event_name: 'Welcome Party', purchased_at: new Date().toISOString() }],
    { ids: { 'Welcome Party': 'w' }, noms });
  assert.equal(r.parSoiree[0].nom, 'Sunset Welcome');
  assert.equal(r.recentes[0].soiree, 'Sunset Welcome');
});

test('remboursements d’une soirée : soirée et pass au nom actuel, commandes trouvées par l’ancien nom', async () => {
  process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
  fauxModule('stripe', function Stripe() { return { paymentIntents: { retrieve: async () => ({ amount: 1, amount_received: 1, amount_refunded: 0 }) } }; });
  const lire = f => JSON.parse(readFileSync(new URL(`../donnees/pages/${f}.json`, import.meta.url), 'utf8'));
  const portimao = lire('portimao'), sunday = lire('portimao-2027-sunday-funday');
  const reglages = {
    'site:page:en:portimao': { ...portimao, packages: { ...portimao.packages, liste: portimao.packages.liste.map(p => p.billet_id === 'pt27_pass_all' ? { ...p, nom: 'Royal Infinite Pass' } : p) } },
    'site:page:en:portimao-2027-sunday-funday': { ...sunday, nom: 'Old School Music Party' },
  };
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', STRIPE_SECRET_KEY: 'sk_test' });
  const cmd = (id, event_name) => ({ id, event_name, amount_total: 9000, quantity: 1, payment_status: 'paid', stripe_payment_intent_id: 'pi_' + id });
  utiliserBase(fausseBase({ event_orders: [cmd('d1', 'Sunday Funday'), cmd('p1', 'VIP Infinite Pass · Portimao 2027')],
    event_tickets: [{ order_id: 'd1', ticket_id: 'pt27_sunday_funday', event_date: '' }, { order_id: 'p1', ticket_id: 'pt27_sunday_funday', event_date: '' }], app_settings: [] }));
  const vrai = globalThis.fetch;
  globalThis.fetch = async url => {
    const k = decodeURIComponent(String(url).split('key=eq.')[1] || '');
    return new Response(JSON.stringify(reglages[k] ? [{ value: JSON.stringify(reglages[k]) }] : []));
  };
  try {
    const { createAdminToken } = req('../netlify/functions/lib/admin-auth.js');
    const { handler } = req('../netlify/functions/admin-event-orders.js');
    const r = await handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, queryStringParameters: { eventId: 'pt27_sunday_funday' } });
    assert.equal(r.statusCode, 200, r.body);
    const corps = JSON.parse(r.body);
    assert.equal(corps.eventName, 'Old School Music Party');
    assert.deepEqual(corps.fullRefundOrders.map(o => o.id), ['d1']);
    assert.deepEqual(corps.partialRefundOrders.map(o => [o.id, o.packageName]), [['p1', 'Royal Infinite Pass']]);
  } finally { globalThis.fetch = vrai; }
});
