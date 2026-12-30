// Admin Ventes → Listes : inscrits de chaque liste courte (Get notified e-mail seul, listes d'attente), plus récents d'abord.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
process.env.SUPABASE_URL = 'https://x.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');
const { handler } = require('../netlify/functions/admin-listes.js');

const jeton = () => createAdminToken('lea');
const appel = h => handler({ httpMethod: 'GET', headers: h || { authorization: 'Bearer ' + jeton() } });
const ligne = (liste, email, t) => ({ key: `site:liste:${liste}:${email.length.toString(16).padStart(16, '0')}`, value: JSON.stringify({ email, liste, t }) });

test('regroupe par liste, nomme le billet, plus récents d’abord ; ignore les autres réglages', async () => {
  const def = catalogue.listTicketDefinitions()[0];
  utiliserBase(fausseBase({ app_settings: [
    ligne('notif:paris', 'a@x.co', '2026-12-01T10:00:00Z'),
    ligne('notif:paris', 'bb@x.co', '2026-12-02T10:00:00Z'),
    ligne(`attente:${def.id}`, 'ccc@x.co', '2026-12-03T10:00:00Z'),
    { key: 'site:codes_promo', value: '{}' },
  ] }));
  const r = await appel();
  assert.equal(r.statusCode, 200);
  const { listes } = JSON.parse(r.body);
  const paris = listes.find(l => l.liste === 'notif:paris');
  assert.deepEqual(paris.inscrits.map(i => i.email), ['bb@x.co', 'a@x.co']);
  assert.equal(paris.type, 'notif');
  const att = listes.find(l => l.type === 'attente');
  assert.equal(att.nom, def.name);
  assert.equal(listes.length, 2);
});

test('sans jeton : 401', async () => {
  assert.equal((await appel({})).statusCode, 401);
});

test('sign-up : liste membres:site nommée « Sign up », prénom, nom et téléphone rendus', async () => {
  utiliserBase(fausseBase({ app_settings: [
    { key: 'site:liste:membres:site:00000000000000aa', value: JSON.stringify({ email: 'k@x.co', liste: 'membres:site', prenom: 'Keisha', nom: 'B', tel: '+447123456789', t: '2026-12-04T10:00:00Z' }) },
  ] }));
  const { listes } = JSON.parse((await appel()).body);
  assert.equal(listes[0].type, 'membres');
  assert.equal(listes[0].nom, 'Sign up');
  assert.deepEqual(listes[0].inscrits[0], { email: 'k@x.co', t: '2026-12-04T10:00:00Z', prenom: 'Keisha', nom: 'B', tel: '+447123456789' });
});

test('achats des inscrits : soirées et séjours payés, sans montant ; remboursé ou autre personne : absent ; lecture ratée : null', async () => {
  const tables = { app_settings: [ligne('notif:paris', 'Ana@x.co', '2026-12-01T10:00:00Z'), ligne('notif:paris', 'bobby@x.co', '2026-12-01T10:00:00Z')],
    event_orders: [{ id: 1, customer_email: 'ana@X.co', event_name: 'Welcome Party', purchased_at: '2026-12-02T10:00:00Z', payment_status: 'paid', amount_total: 1500 }, { id: 2, customer_email: 'bobby@x.co', event_name: 'Welcome Party', purchased_at: '2026-12-02T10:00:00Z', payment_status: 'paid' }, { id: 3, customer_email: 'autre@x.co', event_name: 'X', purchased_at: '2026-12-02T10:00:00Z', payment_status: 'paid' }],
    event_tickets: [{ id: 1, order_id: 1, status: 'refunded' }, { id: 2, order_id: 1, status: 'valid' }, { id: 3, order_id: 2, status: 'refunded' }],
    trip_bookings: [{ id: 'b', primary_email: 'ana@x.co', trip_id: 'PC2026', paid_at: '2026-12-05T10:00:00Z', payment_status: 'paid' }, { id: 'c', primary_email: 'bobby@x.co', trip_id: 'PC2026', payment_status: 'pending' }] };
  utiliserBase(fausseBase(tables));
  const { achats } = JSON.parse((await appel()).body);
  assert.deepEqual(achats, { 'ana@x.co': [{ nom: 'Punta Cana 2026', t: '2026-12-05T10:00:00Z' }, { nom: 'Welcome Party', t: '2026-12-02T10:00:00Z' }] });
  utiliserBase(fausseBase(tables, { erreurs: { 'event_orders:select': { message: 'panne' } } }));
  const e = console.error; console.error = () => {};
  try { const r = JSON.parse((await appel()).body); assert.equal(r.achats, null); assert.equal(r.listes.length, 1, 'les inscrits restent lisibles'); } finally { console.error = e; }
});
