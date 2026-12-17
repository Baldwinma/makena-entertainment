// Pass : refusé au paiement si une soirée qu'il donne (choisie pour 3X/Elite, incluse pour VIP) n'a plus assez de places ;
// les billets simples de la même soirée dans le panier comptent aussi. Message clair avec le nom affiché.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const sessions = [];
fauxModule('stripe', function Stripe() {
  return { checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_' + sessions.length, client_secret: 'sec' }; }, expire: async id => ({ id }) } },
    coupons: { create: async c => ({ id: 'co', ...c }) }, promotionCodes: { list: async () => ({ data: [] }) } };
});
const require = createRequire(import.meta.url);
const { placesParSoiree } = require('../netlify/functions/lib/places-pass.js');
const { getTicketDefinition } = require('../netlify/functions/lib/ticket-catalog.js');

const portimao = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url), 'utf8'));
const reglages = { 'site:page:en:portimao': { ...portimao, statut: 'en_vente', ouverture: '', evenements: portimao.evenements.map(e => ({ ...e, ouverture: '', ...(e.billet_id === 'pt27_closing_night' ? { nom: 'Makena Farewell' } : {}) })) },
  /* renommée aussi dans sa page soirée : le programme du site prend le nom de cette page */
  'site:page:en:portimao-2027-closing-night': { ...JSON.parse(readFileSync(new URL('../donnees/pages/portimao-2027-closing-night.json', import.meta.url), 'utf8')), nom: 'Makena Farewell' } };
/* places restantes de la soirée de clôture : capacité de chaque palier fixée par l'admin */
const capacite = n => getTicketDefinition('pt27_closing_night').tiers.map((t, i) => ({ ticket_id: 'pt27_closing_night', tier_id: t.id, price_cents: null, capacity: i === 0 ? n : 0 }));

async function payer(corps, places) {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
  sessions.length = 0;
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-11T12:00:00Z') });
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: capacite(places),
    app_settings: Object.entries(reglages).map(([key, v]) => ({ key, value: JSON.stringify(v) })) }));
  const vrai = globalThis.fetch;
  globalThis.fetch = async url => { const k = decodeURIComponent(String(url).split('key=eq.')[1] || ''); return new Response(JSON.stringify(reglages[k] ? [{ value: JSON.stringify(reglages[k]) }] : [])); };
  const err = console.error; console.error = () => {};
  try { return await require('../netlify/functions/create-checkout-session.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify(corps) }); }
  finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}
const pass3 = (choix, quantity = 1) => ({ items: [{ ticketId: 'pt27_pass_3', quantity }], packageEvents: { pt27_pass_3: choix } });

test('places demandées par soirée : billets simples + pass choisis (par pass acheté) + VIP + groupe', () => {
  const m = placesParSoiree([{ ticketId: 'pt27_closing_night', quantity: 2 }, { ticketId: 'pt27_pass_3', quantity: 2 }, { ticketId: 'pt27_pass_all', quantity: 1 }],
    { packageEvents: { pt27_pass_3: ['pt27_welcome_party', 'pt27_closing_night', 'pt27_closing_night', 'pas_une_soiree'] } });
  assert.equal(m.get('pt27_closing_night'), 2 + 2 * 2 + 1);
  assert.equal(m.get('pt27_welcome_party'), 2 + 1);
  assert.equal(m.has('pas_une_soiree'), false);
  const g = placesParSoiree([{ ticketId: 'pt27_pass_5', quantity: 1 }], { packageMeta: { pt27_pass_5: { group_mode: true, group_event_id: 'pt27_closing_night', group_count: 9 } } });
  assert.equal(g.get('pt27_closing_night'), 5, 'groupe plafonné aux places du pass');
});

test('3X avec une soirée complète : refusé (409), nom affiché dans le message, aucune session Stripe', async () => {
  const r = await payer(pass3(['pt27_welcome_party', 'pt27_sunday_funday', 'pt27_closing_night']), 0);
  assert.equal(r.statusCode, 409, r.body);
  assert.match(JSON.parse(r.body).error, /Makena Farewell/);
  assert.equal(sessions.length, 0);
});

test('3X : soirée avec 1 place, 2 pass achetés → refusé ; 1 pass → accepté', async () => {
  const choix = ['pt27_welcome_party', 'pt27_sunday_funday', 'pt27_closing_night'];
  assert.equal((await payer(pass3(choix, 2), 1)).statusCode, 409);
  const ok = await payer(pass3(choix, 1), 1);
  assert.equal(ok.statusCode, 200, ok.body);
});

test('VIP (toutes les soirées) refusé si l’une est complète', async () => {
  const r = await payer({ items: [{ ticketId: 'pt27_pass_all', quantity: 1 }] }, 0);
  assert.equal(r.statusCode, 409, r.body);
  assert.match(JSON.parse(r.body).error, /Makena Farewell/);
});

test('billet simple + pass sur la même soirée : leur total compte', async () => {
  const r = await payer({ items: [{ ticketId: 'pt27_closing_night', quantity: 1 }, { ticketId: 'pt27_pass_3', quantity: 1 }],
    packageEvents: { pt27_pass_3: ['pt27_welcome_party', 'pt27_sunday_funday', 'pt27_closing_night'] } }, 1);
  assert.equal(r.statusCode, 409, r.body);
});
