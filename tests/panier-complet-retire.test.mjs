// Panier : un billet devenu complet est retiré tout seul, avec un message qui le nomme ; le reste du panier est gardé.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';

const MAINTENANT = new Date('2026-12-11T12:00:00Z');
let srv, b, OFFRES;
before(async () => { srv = await serveur(); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: MAINTENANT }); });
after(async () => { await b.close(); srv.close(); });

const ligne = id => { const s = OFFRES.soirees.find(o => o.id === id) || OFFRES.passes.find(o => o.id === id);
  return { ticketId: id, quantity: 1, name: s.nom, price: s.prix, currency: s.devise }; };
const page = async ({ w = 375, cart = [], complets = [] } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFFRES) }));
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ events: complets.map(ticketId => ({ ticketId, soldOut: true, tiers: [] })) }) }));
  await ctx.addInitScript(c => { if (!sessionStorage.getItem('pose')) { localStorage.setItem('makena_cart', JSON.stringify(c)); sessionStorage.setItem('pose', '1'); } }, cart);
  const p = await ctx.newPage(); p.ctx = ctx; p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.locator('.cart-panel--open').waitFor();
  return p;
};
const ids = async p => JSON.parse(await p.evaluate(() => localStorage.getItem('makena_cart'))).map(l => l.ticketId);

test('billet complet : retiré du panier tout seul, message qui le nomme, le reste gardé (375 et 1280)', async () => {
  for (const w of [375, 1280]) {
    const cart = [ligne('pt27_welcome_party'), ligne('pt27_closing_night')];
    const p = await page({ w, cart, complets: ['pt27_closing_night'] });
    await p.waitForFunction(() => !JSON.parse(localStorage.getItem('makena_cart')).some(l => l.ticketId === 'pt27_closing_night'), null, { timeout: 3000 });
    assert.deepEqual(await ids(p), ['pt27_welcome_party']);
    const avis = p.locator('[data-panier-retire]');
    await avis.waitFor();
    assert.equal(await avis.getAttribute('role'), 'status');
    assert.match(await avis.textContent(), new RegExp(cart[1].name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '.*sold out', 'i'));
    assert.equal(await p.locator('.cart-item[data-id="pt27_closing_night"]').count(), 0);
    assert.ok(await p.locator('.cart-item[data-id="pt27_welcome_party"]').isVisible());
    assert.ok(parseFloat(await avis.evaluate(x => getComputedStyle(x).fontSize)) >= 12);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(p.errs, []);
    await p.ctx.close();
  }
});

test('panier entièrement complet : vidé, le message reste visible avec le panier vide', async () => {
  const p = await page({ cart: [ligne('pt27_closing_night')], complets: ['pt27_closing_night'] });
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('makena_cart')).length === 0, null, { timeout: 3000 });
  await p.locator('[data-panier-retire]').waitFor();
  assert.ok(await p.locator('.cart-panel__empty').isVisible());
  await p.ctx.close();
});

test('rien de complet : rien retiré, aucun message', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party')], complets: [] });
  await p.waitForTimeout(600);
  assert.deepEqual(await ids(p), ['pt27_welcome_party']);
  assert.equal(await p.locator('[data-panier-retire]').count(), 0);
  await p.ctx.close();
});

test('soirée renommée après l’ajout : le panier prend le nom actuel', async () => {
  const actuel = ligne('pt27_welcome_party');
  const p = await page({ w: 375, cart: [{ ...actuel, name: 'Ancien nom' }] });
  await p.waitForFunction(n => JSON.parse(localStorage.getItem('makena_cart'))[0].name === n, actuel.name, { timeout: 3000 });
  await p.waitForFunction(n => document.querySelector('.cart-item[data-id="pt27_welcome_party"]')?.textContent.includes(n), actuel.name, { timeout: 3000 });
  assert.ok(!(await p.locator('.cart-panel').textContent()).includes('Ancien nom'));
  assert.deepEqual(p.errs, []);
  await p.ctx.close();
});
