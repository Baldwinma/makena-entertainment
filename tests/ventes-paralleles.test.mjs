// Écran Ventes (admin-sales-summary) : toutes les lectures partent en même temps. Garde-fous : commandes illisibles = 500,
// tableau de bord illisible = vue simple seule (200, tableau null).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
/* réglages (REST) et taux de change : aucune ligne, aucun appel réseau réel */
globalThis.fetch = async () => new Response('[]');
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { handler } = require('../netlify/functions/admin-sales-summary.js');
const appel = () => handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') } });
const muet = async f => { const e = console.error; console.error = () => {}; try { return await f(); } finally { console.error = e; } };
const commande = { id: 'o1', payment_status: 'paid', amount_total: 5000, currency: 'eur', quantity: 1, event_name: 'X', purchased_at: '2026-12-20T10:00:00Z' };

test('commandes illisibles : 500, même si le reste se lit', async () => {
  utiliserBase(fausseBase({ event_orders: [commande] }, { erreurs: { 'event_orders:select': { message: 'panne' } } }));
  const r = await muet(appel);
  assert.equal(r.statusCode, 500);
});

test('tableau de bord illisible : vue simple servie, tableau null', async () => {
  utiliserBase(fausseBase({ event_orders: [commande] }, { erreurs: { 'event_tickets:select': { message: 'panne' } } }));
  const r = await muet(appel);
  assert.equal(r.statusCode, 200, r.body);
  const d = JSON.parse(r.body);
  assert.equal(d.totaux.commandes, 1);
  assert.equal(d.tableau, null);
});
