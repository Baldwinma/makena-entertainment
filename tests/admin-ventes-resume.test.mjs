// Ventes · vue d'ensemble (admin-sales-summary) : totaux, 30 jours, tendance, classement des soirées, dernières commandes.
// Lit seulement les commandes payées, par pages (plus de 1000 commandes comptées), sans appel à Stripe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { resumer } = require('../netlify/functions/admin-sales-summary.js');

const MAINTENANT = Date.parse('2026-12-14T15:00:00Z');
const C = (id, e, m, q, j, n = 'Ama', mail = 'ama@x.com') => ({ id, event_name: e, amount_total: m, quantity: q, purchased_at: j + 'T10:00:00Z', customer_name: n, customer_email: mail, currency: 'usd' });

test('resumer : totaux, panier moyen, acheteurs uniques (adresse sans casse), classement par montant', () => {
  const r = resumer([
    C('a', 'Boat', 8000, 2, '2026-12-14'), C('b', 'Boat', 4000, 1, '2026-12-01', 'Kojo', 'K@x.com'),
    C('c', 'Brunch', 15000, 3, '2026-12-10', 'Efua', 'k@x.com'), C('d', 'Brunch', 1000, 1, '2026-10-01', 'Ama', 'AMA@x.com ')], { maintenant: MAINTENANT, ids: { Boat: 'boat_id' } });
  assert.deepEqual(r.totaux, { revenu: 28000, commandes: 4, billets: 7, panier: 7000, acheteurs: 2, devise: 'usd' });
  assert.deepEqual(r.parSoiree.map(s => [s.nom, s.revenu, s.commandes, s.billets, s.id]), [['Brunch', 16000, 2, 4, null], ['Boat', 12000, 2, 3, 'boat_id']]);
  assert.equal(r.recentes[0].id, 'a');
  assert.equal(r.recentes[0].id_soiree, 'boat_id');
});

test('resumer : 30 jours jusqu’à aujourd’hui, jours vides à zéro, tendance comparée aux 30 jours d’avant', () => {
  const r = resumer([C('a', 'X', 5000, 1, '2026-12-14'), C('b', 'X', 3000, 2, '2026-11-15'), C('c', 'X', 2000, 1, '2026-11-14'), C('d', 'X', 9999, 1, '2026-09-01')], { maintenant: MAINTENANT });
  assert.equal(r.parJour.length, 30);
  assert.equal(r.parJour[0].jour, '2026-11-15');
  assert.equal(r.parJour.at(-1).jour, '2026-12-14');
  assert.deepEqual(r.parJour.at(-1), { jour: '2026-12-14', revenu: 5000, billets: 1 });
  assert.equal(r.parJour[1].revenu, 0);
  assert.deepEqual(r.tendance, { revenu30: 8000, revenuPrec: 2000 });
});

test('resumer : aucune commande → zéros, pas de division par zéro', () => {
  const r = resumer([], { maintenant: MAINTENANT });
  assert.deepEqual(r.totaux, { revenu: 0, commandes: 0, billets: 0, panier: 0, acheteurs: 0, devise: 'usd' });
  assert.deepEqual(r.parSoiree, []); assert.deepEqual(r.recentes, []);
});

test('fonction : 1500 commandes payées toutes comptées, les autres ignorées ; sans jeton : 401 ; base en panne : 500', async () => {
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  const commandes = Array.from({ length: 1500 }, (_, i) => ({ ...C('o' + i, 'Boat', 100, 1, '2026-12-01'), payment_status: 'paid' }));
  commandes.push({ ...C('x', 'Boat', 99999, 9, '2026-12-01'), payment_status: 'pending' });
  const vrai = globalThis.fetch, err = console.error;
  globalThis.fetch = async () => new Response('[]'); console.error = () => {};
  try {
    const { handler } = require('../netlify/functions/admin-sales-summary.js');
    utiliserBase(fausseBase({ event_orders: commandes }, { plafond: 1000 }));
    const r = await handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') } });
    assert.equal(r.statusCode, 200, r.body);
    const c = JSON.parse(r.body);
    assert.equal(c.totaux.commandes, 1500); assert.equal(c.totaux.revenu, 150000);
    assert.equal((await handler({ httpMethod: 'GET', headers: {} })).statusCode, 401);
    utiliserBase(fausseBase({}, { erreurs: { 'event_orders:select': { message: 'panne' } } }));
    const p = await handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') } });
    assert.equal(p.statusCode, 500);
    assert.doesNotMatch(p.body, /panne/, 'pas de détail interne renvoyé');
  } finally { globalThis.fetch = vrai; console.error = err; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; }
});
