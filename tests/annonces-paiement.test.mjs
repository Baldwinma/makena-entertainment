// Paiement : un billet dont la page publiée n'est pas en vente (annonce, passé, ouverture future) est refusé
// avant toute session Stripe ; la même page en vente le laisse payer.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const sessions = [];
fauxModule('stripe', function Stripe() { return { checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_' + sessions.length, client_secret: 'sec' }; }, expire: async () => ({}) } } }; });
const require = createRequire(import.meta.url);
const P = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url)));

async function payer(page, ticketId) {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
  sessions.length = 0;
  require('../netlify/functions/lib/site-tickets.js').oublierCache();
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') });
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [] }));
  const vrai = globalThis.fetch;
  globalThis.fetch = async url => {
    const u = decodeURIComponent(String(url));
    if (u.includes('site:index')) return Response.json([{ key: 'site:index', value: JSON.stringify([{ id: 'portimao', modele: 'festival', statut: 'publie' }]) }]);
    if (u.includes('site:page:en:portimao')) return Response.json([{ key: 'site:page:en:portimao', value: JSON.stringify(page) }]);
    return Response.json([]);
  };
  const err = console.error; console.error = () => {};
  try { return await require('../netlify/functions/create-checkout-session.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ items: [{ ticketId, quantity: 1 }] }) }); }
  finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}

const soiree = P.evenements[0].billet_id;

test('page annoncée (billets affichés) : billet d’une soirée refusé, 409, aucune session', async () => {
  const r = await payer({ ...P, statut: 'annonce', ouverture: '' }, soiree);
  assert.equal(r.statusCode, 409, r.body);
  assert.match(JSON.parse(r.body).error, /is not on sale yet/);
  assert.equal(sessions.length, 0);
});

test('page annoncée (billets cachés) : pass refusé', async () => {
  const r = await payer({ ...P, statut: 'annonce_cache', ouverture: '' }, P.packages.liste[0].billet_id);
  assert.equal(r.statusCode, 409, r.body);
  assert.equal(sessions.length, 0);
});

test('même page en vente : le billet se paie', async () => {
  const r = await payer({ ...P, statut: 'en_vente', ouverture: '' }, soiree);
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(sessions.length, 1);
});
