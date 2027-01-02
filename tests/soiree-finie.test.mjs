// Pendant la semaine : une soirée finie n'est pas « complète » (pas de liste d'attente), et un pass « toutes les soirées »
// dont une soirée est finie ou complète n'est plus montré en vente (le paiement le refusait déjà, avec un message faux).
import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';

const sessions = [];
fauxModule('stripe', function Stripe() {
  return { checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_' + sessions.length, client_secret: 'sec' }; }, expire: async id => ({ id }) } },
    coupons: { create: async c => ({ id: 'co', ...c }) }, promotionCodes: { list: async () => ({ data: [] }) } };
});
const require = createRequire(import.meta.url);
const cat = require('../netlify/functions/lib/ticket-catalog.js');
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });

const AVANT = '2027-06-01T12:00:00Z', APRES = '2027-06-08T09:00:00Z'; /* Welcome Party : finie le 6 juin à 4 h, délai de 24 h passé */
async function le(quand, faire, overrides = []) {
  mock.timers.enable({ apis: ['Date'], now: Date.parse(quand) });
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: overrides, app_settings: [] }));
  const vrai = globalThis.fetch, err = console.error;
  globalThis.fetch = async () => new Response('[]', { status: 200 }); console.error = () => {};
  sessions.length = 0;
  try { return await faire(); } finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}
const dispo = (quand, overrides) => le(quand, async () => {
  const evs = JSON.parse((await require('../netlify/functions/ticket-availability.js').handler({ httpMethod: 'GET' })).body).events;
  return id => evs.find(e => e.ticketId === id);
}, overrides);
const payer = (quand, corps, overrides) => le(quand, async () => {
  const r = await require('../netlify/functions/create-checkout-session.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify(corps) });
  return { statut: r.statusCode, ...JSON.parse(r.body) };
}, overrides);
const closingComplete = cat.getTicketDefinition('pt27_closing_night').tiers.map(t => ({ ticket_id: 'pt27_closing_night', tier_id: t.id, price_cents: null, capacity: 0 }));

test('disponibilité : soirée finie marquée « fini », soirée seulement complète non', async () => {
  const d = await dispo(APRES, closingComplete);
  assert.equal(d('pt27_welcome_party').soldOut, true);
  assert.equal(d('pt27_welcome_party').fini, true);
  assert.equal(d('pt27_closing_night').soldOut, true);
  assert.ok(!d('pt27_closing_night').fini, 'complète n’est pas finie');
  assert.ok(!d('pt27_red_flag_party').fini);
});

test('disponibilité : le pass VIP se ferme quand une de ses soirées est finie ou complète ; 3X reste ouvert', async () => {
  assert.equal((await dispo(AVANT))('pt27_pass_all').soldOut, false);
  const apres = (await dispo(APRES))('pt27_pass_all');
  assert.equal(apres.soldOut, true); assert.equal(apres.fini, true); assert.equal(apres.activeTier, null);
  assert.ok(apres.tiers.every(t => !t.active));
  const complet = (await dispo(AVANT, closingComplete))('pt27_pass_all');
  assert.equal(complet.soldOut, true); assert.ok(!complet.fini);
  assert.equal((await dispo(APRES))('pt27_pass_3').soldOut, false, 'pass au choix : il reste des soirées');
});

test('paiement : message juste pour une soirée finie et pour le VIP', async () => {
  const choix = await payer(APRES, { items: [{ ticketId: 'pt27_pass_3', quantity: 1 }], packageEvents: { pt27_pass_3: ['pt27_welcome_party', 'pt27_red_flag_party', 'pt27_closing_night'] } });
  assert.equal(choix.statut, 409); assert.match(choix.error, /is over\. Pick another party/);
  const vip = await payer(APRES, { items: [{ ticketId: 'pt27_pass_all', quantity: 1 }] });
  assert.equal(vip.statut, 409); assert.match(vip.error, /no longer on sale/i); assert.doesNotMatch(vip.error, /Pick another/);
  const seul = await payer(APRES, { items: [{ ticketId: 'pt27_welcome_party', quantity: 1 }] });
  assert.equal(seul.statut, 409); assert.match(seul.error, /is over/); assert.doesNotMatch(seul.error, /sold out/);
  assert.equal(sessions.length, 0);
});

test('VIP : une soirée ajoutée au programme compte aussi dans les places demandées', () => {
  const { placesParSoiree } = require('../netlify/functions/lib/places-pass.js');
  const dans = cat.soireesIncluses('pt27_pass_all');
  cat.setSiteTickets([{ id: 'site_ajout', name: 'Added', currency: 'eur', siteActive: true, amount: 1000, tiers: [{ id: 'tier_1', name: 'A', amount: 1000, capacity: 1 }], date: 'June 9, 2027' }]);
  cat.setGroupesPass({ pt27_pass_all: [{ billet_id: 'site_ajout', type: 'nuit' }] });
  try {
    const m = placesParSoiree([{ ticketId: 'pt27_pass_all', quantity: 2 }]);
    assert.equal(m.get('site_ajout'), 2); assert.equal(m.size, dans.length + 1);
  } finally { cat.setGroupesPass({}); cat.setSiteTickets([]); }
});

let srv, b;
before(async () => { srv = await serveur(enVente); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const evt = (ticketId, o = {}) => ({ ticketId, name: ticketId, soldOut: true, tiers: [{ id: 'tier_1', name: 'x', amount: 1500, currency: 'eur', soldOut: true, active: false }], activeTier: null, ...o });
async function page(chemin, events, avant = () => {}) {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/ticket-availability*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ events }) }));
  await ctx.addInitScript(avant);
  const p = await ctx.newPage(); await p.goto(srv.url + chemin, { waitUntil: 'load' });
  return { p, ctx };
}

test('programme : soirée finie → « Ended », sans liste d’attente ; complète → « Sold out » et liste d’attente ; VIP « Ended »', async () => {
  const { p, ctx } = await page('/portimao', [evt('pt27_welcome_party', { fini: true }), evt('pt27_closing_night'), evt('pt27_pass_all', { fini: true })]);
  const fini = p.locator('.fs-dr[data-ticket-id="pt27_welcome_party"]'), complet = p.locator('.fs-dr[data-ticket-id="pt27_closing_night"]');
  await p.locator('.fs-dr.is-out').nth(1).waitFor({ state: 'attached' });
  assert.equal(await fini.locator('.fs-add').textContent(), 'Ended');
  assert.equal(await fini.locator('.fs-att').count(), 0);
  assert.equal(await fini.locator('.fs-rl li small', { hasText: 'Sold out' }).count(), 0);
  assert.equal(await complet.locator('.fs-add').textContent(), 'Sold out');
  assert.equal(await complet.locator('.fs-att').count(), 1);
  assert.equal(await p.locator('.pk-c[data-pass="pt27_pass_all"] .pk-rel').textContent(), 'Ended');
  await ctx.close();
});

test('choix du pass 3X : une soirée finie ou complète ne peut plus être ajoutée', async () => {
  const { p, ctx } = await page('/portimao', [evt('pt27_welcome_party', { fini: true }), evt('pt27_closing_night')]);
  await p.locator('.fs-dr.is-out').nth(1).waitFor({ state: 'attached' });
  await p.locator('.pk-c[data-pass="pt27_pass_3"] .pk-ch').click();
  const o = id => p.locator(`.pk-o[data-e="${id}"]`);
  await o('pt27_red_flag_party').waitFor();
  assert.equal(await o('pt27_welcome_party').locator('.pk-pl, button').last().isDisabled(), true);
  assert.equal(await o('pt27_closing_night').locator('button').last().isDisabled(), true);
  assert.equal(await o('pt27_red_flag_party').locator('button').last().isDisabled(), false);
  assert.match(await o('pt27_welcome_party').textContent(), /Ended/);
  assert.match(await o('pt27_closing_night').textContent(), /Sold out/);
  await ctx.close();
});
