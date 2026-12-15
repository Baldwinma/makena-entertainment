// Billets et prix (admin) : chaque release porte ses ventes (vendues, en cours, épuisée) pour les cartes par soirée.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { oublierCache } = require('../netlify/functions/lib/site-tickets.js');
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');
const dispo = require('../netlify/functions/lib/tier-availability.js');
const fn = require('../netlify/functions/admin-ticket-config.js');

let vrai;
before(() => { vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]', { status: 200 }); });
after(() => { globalThis.fetch = vrai; });

const d27 = catalogue.getTicketDefinition('pt27_welcome_party');
const vendu = n => Array.from({ length: n }, () => ({ status: 'valid', ticket_tier_id: 'tier_1', event_name: d27.name, ticket_id: 'pt27_welcome_party', event_date: d27.date }));
const lire = async donnees => {
  oublierCache();
  utiliserBase(fausseBase(donnees, { reel: true }));
  const r = await fn.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea', { role: 'proprietaire' }) }, body: '' });
  assert.equal(r.statusCode, 200, r.body);
  return JSON.parse(r.body).tickets;
};

test('GET : ventes par release (vendues, active, epuisee) et état de la soirée', async () => {
  const tickets = await lire({ ticket_config_overrides: [{ ticket_id: 'pt27_welcome_party', tier_id: 'tier_1', price_cents: 1500, capacity: 4 }], app_settings: [], event_tickets: vendu(4), event_ticket_reservations: [] });
  const w = tickets.find(t => t.id === 'pt27_welcome_party');
  assert.deepEqual([w.tiers[0].vendues, w.tiers[0].epuisee, w.tiers[0].active], [4, true, false]);
  assert.deepEqual([w.tiers[1].vendues, w.tiers[1].active], [0, true]);
  assert.equal(w.enVente, true);
  assert.equal(w.fermee, false);
});

test('soirée fermée ou passée : ventes inconnues (null), jamais la capacité inventée', async () => {
  const tickets = await lire({ ticket_config_overrides: [], app_settings: [], event_tickets: [], event_ticket_reservations: [] });
  const ferme = tickets.find(t => t.fermee);
  assert.ok(ferme, 'au moins une soirée fermée dans le catalogue');
  assert.ok(ferme.tiers.every(x => x.vendues === null && x.active === false));
  assert.equal(ferme.enVente, false);
});

test('ventes illisibles : la configuration des prix reste servie', async () => {
  const base = fausseBase({ ticket_config_overrides: [], app_settings: [], event_tickets: [], event_ticket_reservations: [] }, { reel: true });
  const tickets = await (async () => {
    oublierCache(); utiliserBase(base);
    const orig = dispo.listAvailability;
    dispo.listAvailability = async () => { throw new Error('base indisponible'); };
    try {
      const r = await fn.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea', { role: 'proprietaire' }) }, body: '' });
      assert.equal(r.statusCode, 200);
      return JSON.parse(r.body).tickets;
    } finally { dispo.listAvailability = orig; }
  })();
  const w = tickets.find(t => t.id === 'pt27_welcome_party');
  assert.equal(w.tiers[0].vendues, undefined);
  assert.equal(w.enVente, undefined);
});
