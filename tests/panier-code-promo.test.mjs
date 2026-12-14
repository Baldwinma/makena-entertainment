// Panier : champ « code promo ou parrainage » visible pour tous les billets ; le code tapé part avec codeSaisi,
// un code refusé (champ: 'promo') s'affiche sous le champ ; la mention des pass n'apparaît qu'avec un pass.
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
const page = async ({ w = 375, cart = [], reponse = { status: 500, body: '{"error":"test"}' } } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFFRES) }));
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"events":[]}' }));
  ctx.posts = [];
  await ctx.route('**/.netlify/functions/create-checkout-session', r => { ctx.posts.push(JSON.parse(r.request().postData() || '{}')); r.fulfill({ status: reponse.status, contentType: 'application/json', body: reponse.body }); });
  await ctx.addInitScript(c => { if (!sessionStorage.getItem('pose')) { localStorage.setItem('makena_cart', JSON.stringify(c)); sessionStorage.setItem('pose', '1'); } }, cart);
  const p = await ctx.newPage(); p.ctx = ctx; p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.locator('.cart-panel--open').waitFor();
  await p.waitForTimeout(500);
  return p;
};

test('billet seul : champ visible avec libellé, sans la mention des pass ; le code tapé part avec codeSaisi', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party')] });
  const champ = p.locator('#makena-referral-code');
  assert.ok(await champ.isVisible(), 'champ visible sans pass');
  assert.match(await p.locator('label[for="makena-referral-code"]').textContent(), /promo/i);
  assert.ok(!(await p.locator('#makena-referral-pass').isVisible()), 'pas de mention des pass');
  const t = await champ.evaluate(x => parseFloat(getComputedStyle(x).fontSize));
  assert.ok(t >= 16);
  await champ.fill('summer10');
  await p.locator('#makena-cart-checkout').click();
  await p.waitForTimeout(500);
  assert.equal(p.ctx.posts.length, 1);
  assert.equal(p.ctx.posts[0].referralCode, 'SUMMER10');
  assert.equal(p.ctx.posts[0].codeSaisi, true);
  assert.deepEqual(p.errs, []);
  await p.ctx.close();
});

test('code de lien gardé : part sans codeSaisi', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party')] });
  await p.evaluate(() => localStorage.setItem('makena_ref', JSON.stringify({ code: 'AMB1', t: Date.now() })));
  await p.locator('#makena-cart-checkout').click();
  await p.waitForTimeout(500);
  assert.equal(p.ctx.posts[0].referralCode, 'AMB1');
  assert.equal(p.ctx.posts[0].codeSaisi, undefined);
  await p.ctx.close();
});

test('code refusé : le message s’affiche aussi sous le champ, effacé à la saisie', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party')], reponse: { status: 400, body: JSON.stringify({ error: 'This promo code has expired.', champ: 'promo' }) } });
  await p.locator('#makena-referral-code').fill('OLD');
  await p.locator('#makena-cart-checkout').click();
  await p.locator('.checkout-modal__error').waitFor();
  assert.match(await p.locator('.checkout-modal__error').textContent(), /expired/);
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  const err = p.locator('#makena-promo-err');
  await err.waitFor();
  assert.match(await err.textContent(), /expired/);
  assert.equal(await p.locator('#makena-referral-code').getAttribute('aria-invalid'), 'true');
  await p.locator('#makena-referral-code').fill('NEW');
  assert.ok(!(await err.isVisible()), 'erreur effacée à la saisie');
  await p.ctx.close();
});

test('pass dans le panier : mention des pass visible', async () => {
  const p = await page({ cart: [ligne('pt27_pass_3')] });
  assert.ok(await p.locator('#makena-referral-pass').isVisible());
  await p.ctx.close();
});
