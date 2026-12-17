// Paiement groupé : une soirée renommée après la création du groupe s'affiche sous son nom actuel
// (page /groupe, paiement Stripe, e-mails, admin) ; le groupe garde son identifiant de billet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
const G = require('../netlify/functions/lib/groupes.js');
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const admin = require('../netlify/functions/admin-groupes.js');

const futur = new Date(Date.now() + 20 * 3600e3).toISOString();
const g = { id: 'aaaaaaaaaaaa', ticketId: 'pt27_sunday_funday', tierName: 'Release 1', montant: 4500, devise: 'eur', nomSoiree: 'Sunday Funday', cree: '2026-12-01T10:00:00Z', expire: futur, rappel: false, clos: false,
  parts: [{ nom: 'Lio', email: 'lio@x.co', t: 'j'.repeat(20) }] };

async function avecPageRenommee(f) {
  const sunday = JSON.parse(readFileSync(new URL('../donnees/pages/portimao-2027-sunday-funday.json', import.meta.url), 'utf8'));
  const reglages = { 'site:page:en:portimao-2027-sunday-funday': { ...sunday, nom: 'Old School Music Party' } };
  const vrai = globalThis.fetch;
  globalThis.fetch = async url => {
    const k = decodeURIComponent(String(url).split('key=eq.')[1] || '');
    return new Response(JSON.stringify(reglages[k] ? [{ value: JSON.stringify(reglages[k]) }] : []));
  };
  try { return await f(); } finally { globalThis.fetch = vrai; }
}

test('groupe lu : nom actuel de la soirée', async () => {
  const base = fausseBase({ app_settings: [{ key: 'site:groupe:' + g.id, value: JSON.stringify(g) }] });
  const lu = await avecPageRenommee(() => G.lire(base, g.id));
  assert.equal(lu.nomSoiree, 'Old School Music Party');
  assert.equal(lu.ticketId, 'pt27_sunday_funday');
});

test('admin Groupes : nom actuel de la soirée', async () => {
  utiliserBase(fausseBase({ app_settings: [{ key: 'site:groupe:' + g.id, value: JSON.stringify(g) }], event_ticket_reservations: [] }));
  const r = await avecPageRenommee(() => admin.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') } }));
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(JSON.parse(r.body).groupes[0].nomSoiree, 'Old School Music Party');
});

test('admin Ambassadeurs : ventes au nom actuel des soirées (retrouvées par la commande Stripe)', async () => {
  utiliserBase(fausseBase({
    ambassador_applications: [{ id: 'a1', first_name: 'Ana', status: 'approved', created_at: '2026-12-01T10:00:00Z' }],
    ambassador_sales: [
      { id: 's1', ambassador_id: 'a1', stripe_session_id: 'cs_1', event_names: 'Sunday Funday', tickets_count: 1, amount_paid_cents: 4500, purchased_at: '2026-12-02T10:00:00Z' },
      { id: 's2', ambassador_id: 'a1', stripe_session_id: 'manual_1', event_names: 'Cash door', tickets_count: 1, amount_paid_cents: 1000, purchased_at: '2026-12-03T10:00:00Z' },
    ],
    event_orders: [{ id: 'o1', stripe_session_id: 'cs_1' }],
    event_tickets: [{ order_id: 'o1', ticket_id: 'pt27_sunday_funday' }],
    app_settings: [],
  }));
  const amb = require('../netlify/functions/admin-ambassadors.js');
  const r = await avecPageRenommee(() => amb.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, queryStringParameters: {} }));
  assert.equal(r.statusCode, 200, r.body);
  const ventes = JSON.parse(r.body).ambassadors[0].sales;
  assert.equal(ventes.find(v => v.id === 's1').event_names, 'Old School Music Party');
  assert.equal(ventes.find(v => v.id === 's2').event_names, 'Cash door', 'vente manuelle : texte saisi gardé');
});
