// Billets ajoutés dans l'admin (site:billets) : visibles dans les écrans de gestion (scan, commandes, e-mails) ;
// base en panne : un seul essai par période de 10 s, pas d'attente à chaque requête.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const site = require('../netlify/functions/lib/site-tickets.js');

const BILLET = { id: 'site_sunset', nom: 'Sunset Brunch', date: '2027-06-12', heure: '2 PM', lieu: 'D.C.', actif: true, paliers: [{ id: 'tier_1', nom: 'GA', prix: 30, capacite: 100 }] };

test('admin-events liste aussi les billets ajoutés dans l’admin', async () => {
  site.oublierCache();
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  utiliserBase(fausseBase({ event_tickets: [], eventbrite_imports: [] }));
  const vrai = globalThis.fetch;
  globalThis.fetch = async u => new Response(JSON.stringify(String(u).includes('site%3Abillets') ? [{ value: JSON.stringify([BILLET]) }] : []), { status: 200 });
  try {
    const { handler } = require('../netlify/functions/admin-events.js');
    const r = await handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') } });
    assert.equal(r.statusCode, 200, r.body);
    assert.ok(JSON.parse(r.body).events.some(e => e.name === 'Sunset Brunch'), r.body.slice(0, 300));
  } finally { globalThis.fetch = vrai; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; site.oublierCache(); }
});

test('chaque fonction qui lit le catalogue charge d’abord les billets du site', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['admin-event-blast', 'admin-event-content', 'admin-event-orders', 'admin-events', 'get-checkout-session']) {
    assert.match(readFileSync(new URL(`../netlify/functions/${f}.js`, import.meta.url), 'utf8'), /await chargerBilletsSite\(\)/, f);
  }
});

test('base en panne : pas de nouvel essai pendant 10 s', async () => {
  site.oublierCache();
  let appels = 0;
  const f = async () => { appels++; throw new Error('panne'); };
  const env = { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' };
  assert.equal(await site.chargerBilletsSite({ env, f, maintenant: 1_000_000 }), false);
  assert.equal(await site.chargerBilletsSite({ env, f, maintenant: 1_005_000 }), false);
  assert.equal(appels, 1);
  await site.chargerBilletsSite({ env, f, maintenant: 1_011_000 });
  assert.equal(appels, 2);
  site.oublierCache();
});
