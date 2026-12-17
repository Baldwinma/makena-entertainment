// Paiement : la ligne Stripe porte le nom affiché de la soirée (renommée dans l'admin), pas le nom du catalogue ;
// la base garde le nom du catalogue (stocks, listes) et l'identifiant du billet.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const sessions = [];
fauxModule('stripe', function Stripe() {
  return {
    checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_' + sessions.length, client_secret: 'sec' }; }, expire: async id => ({ id }) } },
    coupons: { create: async c => ({ id: 'co', ...c }) }, promotionCodes: { list: async () => ({ data: [] }) },
  };
});
const require = createRequire(import.meta.url);

const portimao = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url), 'utf8'));
const renomme = { ...portimao, statut: 'en_vente', ouverture: '', evenements: portimao.evenements.map(e =>
  e.billet_id === 'pt27_sunday_funday' ? { ...e, nom: 'Old School Music Party', ouverture: '' } : { ...e, ouverture: '' }) };
const pageSoiree = JSON.parse(readFileSync(new URL('../donnees/pages/portimao-2027-sunday-funday.json', import.meta.url), 'utf8'));
/* renommée aussi dans sa page soirée : le programme du site prend le nom de cette page */
const reglages = { 'site:page:en:portimao': renomme, 'site:page:en:portimao-2027-sunday-funday': { ...pageSoiree, nom: 'Old School Music Party' } };

async function payer(items) {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
  sessions.length = 0;
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-11T12:00:00Z') });
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [],
    app_settings: Object.entries(reglages).map(([key, v]) => ({ key, value: JSON.stringify(v) })) }));
  const vrai = globalThis.fetch;
  globalThis.fetch = async url => { const k = decodeURIComponent(String(url).split('key=eq.')[1] || ''); return new Response(JSON.stringify(reglages[k] ? [{ value: JSON.stringify(reglages[k]) }] : [])); };
  const err = console.error; console.error = () => {};
  try { return await require('../netlify/functions/create-checkout-session.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ items }) }); }
  finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}

test('ligne Stripe d’une soirée renommée : nom affiché, identifiant du billet en métadonnée', async () => {
  const r = await payer([{ ticketId: 'pt27_sunday_funday', quantity: 1 }]);
  assert.equal(r.statusCode, 200, r.body);
  const l = sessions[0].line_items[0].price_data.product_data;
  assert.equal(l.name, 'Old School Music Party');
  assert.equal(l.metadata.ticket_id, 'pt27_sunday_funday');
});

test('soirée jamais renommée : nom du programme (identique au catalogue)', async () => {
  const r = await payer([{ ticketId: 'pt27_welcome_party', quantity: 1 }]);
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(sessions[0].line_items[0].price_data.product_data.name, 'Welcome Party');
});
