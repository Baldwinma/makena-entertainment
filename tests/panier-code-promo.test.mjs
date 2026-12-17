// Panier : champ « code promo ou parrainage » + bouton Apply sur la même ligne ; le serveur vérifie le code avant le paiement,
// la remise et le total s'affichent, le code se retire ; un code refusé s'affiche sous le champ. Remise aussi sur les pass.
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
const page = async ({ w = 375, cart = [], reponse = { status: 500, body: '{"error":"test"}' }, verif = null, ref = null } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFFRES) }));
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"events":[]}' }));
  ctx.posts = []; ctx.verifs = [];
  await ctx.route('**/.netlify/functions/verifier-code', r => { const q = JSON.parse(r.request().postData() || '{}'); ctx.verifs.push(q);
    const v = typeof verif === 'function' ? verif(q) : (verif || { status: 400, body: { error: 'This promo code is not valid.' } });
    r.fulfill({ status: v.status, contentType: 'application/json', body: JSON.stringify(v.body) }); });
  await ctx.route('**/.netlify/functions/create-checkout-session', r => { ctx.posts.push(JSON.parse(r.request().postData() || '{}')); r.fulfill({ status: reponse.status, contentType: 'application/json', body: reponse.body }); });
  await ctx.addInitScript(c => { if (!sessionStorage.getItem('pose')) { localStorage.setItem('makena_cart', JSON.stringify(c)); sessionStorage.setItem('pose', '1'); } }, cart);
  if (ref) await ctx.addInitScript(c => localStorage.setItem('makena_ref', JSON.stringify({ code: c, t: Date.now() })), ref);
  const p = await ctx.newPage(); p.ctx = ctx; p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/portimao', { waitUntil: 'load' });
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

const OK = q => ({ status: 200, body: { code: q.code, type: 'admin', remise: 1000, sousTotal: 5000, frais: 156, total: 4156, devise: 'eur' } });

test('Apply sur la même ligne que le champ (44 px), code vérifié : remise et total affichés, champ verrouillé, code envoyé au paiement', async () => {
  for (const w of [375, 1280]) {
    const p = await page({ w, cart: [ligne('pt27_welcome_party')], verif: OK });
    const champ = p.locator('#makena-referral-code'), bouton = p.locator('#makena-code-appliquer');
    const [bc, bb] = [await champ.boundingBox(), await bouton.boundingBox()];
    assert.ok(Math.abs(bc.y - bb.y) < 4 && bb.x > bc.x, 'bouton à droite du champ, même ligne');
    assert.ok(bb.height >= 44 && bb.width >= 44, 'cible 44 px');
    assert.match(await bouton.textContent(), /apply/i);
    await champ.fill('summer10');
    await bouton.click();
    await p.locator('#makena-cart-remise:not([hidden])').waitFor();
    assert.equal(p.ctx.verifs[0].code, 'SUMMER10');
    assert.deepEqual(p.ctx.verifs[0].items, [{ ticketId: 'pt27_welcome_party', quantity: 1 }]);
    assert.match(await p.locator('#makena-cart-remise').textContent(), /SUMMER10[\s\S]*−\s?€10\.00/);
    assert.match(await p.locator('#makena-cart-total').textContent(), /41\.56/);
    assert.match(await p.locator('#makena-cart-fee').textContent(), /1\.56/);
    assert.equal(await champ.getAttribute('readonly'), '');
    assert.match(await bouton.textContent(), /remove/i);
    await p.locator('#makena-cart-checkout').click();
    await p.waitForTimeout(400);
    assert.equal(p.ctx.posts[0].referralCode, 'SUMMER10');
    assert.equal(p.ctx.posts[0].codeSaisi, true);
    assert.deepEqual(p.errs, []);
    await p.ctx.close();
  }
});

test('Entrée applique le code ; Remove le retire et rend le total', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party')], verif: OK });
  const total = await p.locator('#makena-cart-total').textContent();
  await p.locator('#makena-referral-code').fill('DC10');
  await p.locator('#makena-referral-code').press('Enter');
  await p.locator('#makena-cart-remise:not([hidden])').waitFor();
  assert.notEqual(await p.locator('#makena-cart-total').textContent(), total);
  await p.locator('#makena-code-appliquer').click();
  await p.locator('#makena-cart-remise').waitFor({ state: 'hidden' }); /* la ligne se replie (animation) puis se cache */
  assert.equal(await p.locator('#makena-cart-total').textContent(), total);
  assert.equal(await p.locator('#makena-referral-code').inputValue(), '');
  assert.equal(await p.locator('#makena-referral-code').getAttribute('readonly'), null);
  await p.ctx.close();
});

test('code refusé à Apply : message sous le champ, rien d’appliqué', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party')] });
  await p.locator('#makena-referral-code').fill('NOPE');
  await p.locator('#makena-code-appliquer').click();
  const err = p.locator('#makena-promo-err');
  await err.waitFor();
  assert.match(await err.textContent(), /not valid/);
  assert.equal(await p.locator('#makena-referral-code').getAttribute('aria-invalid'), 'true');
  assert.ok(await p.locator('#makena-cart-remise').isHidden());
  await p.ctx.close();
});

test('panier modifié : code revérifié avec les nouvelles quantités', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party')], verif: OK });
  await p.locator('#makena-referral-code').fill('DC10');
  await p.locator('#makena-code-appliquer').click();
  await p.locator('#makena-cart-remise:not([hidden])').waitFor();
  await p.locator('[data-action="inc"]').first().click();
  await p.waitForTimeout(600);
  assert.equal(p.ctx.verifs.length, 2);
  assert.equal(p.ctx.verifs[1].items[0].quantity, 2);
  await p.ctx.close();
});

test('pass + code ambassadeur : plus de mention « pas de remise », la remise s’affiche', async () => {
  const p = await page({ cart: [ligne('pt27_pass_3')], verif: OK });
  assert.equal(await p.locator('#makena-referral-pass').count(), 0);
  await p.locator('#makena-referral-code').fill('AMB10');
  await p.locator('#makena-code-appliquer').click();
  await p.locator('#makena-cart-remise:not([hidden])').waitFor();
  await p.ctx.close();
});

test('venu par un lien d’ambassadeur : code pré-rempli et appliqué tout seul, remise visible avant le paiement', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party')], verif: OK, ref: 'amb10' });
  await p.locator('#makena-cart-remise:not([hidden])').waitFor();
  assert.equal(p.ctx.verifs[0].code, 'AMB10');
  assert.equal(await p.locator('#makena-referral-code').inputValue(), 'AMB10');
  assert.match(await p.locator('#makena-code-appliquer').textContent(), /remove/i);
  assert.ok(await p.locator('#makena-promo-err').isHidden());
  await p.locator('#makena-code-appliquer').click();
  await p.locator('#makena-cart-checkout').click();
  await p.waitForTimeout(400);
  assert.equal(p.ctx.posts[0].referralCode, undefined, 'code retiré : ne part pas au paiement');
  assert.deepEqual(p.errs, []);
  await p.ctx.close();
});

test('lien d’ambassadeur refusé : aucun message, champ vide, le code part quand même au paiement (crédit)', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party')], ref: 'vieux1' });
  await p.waitForTimeout(500);
  assert.equal(p.ctx.verifs.length, 1);
  assert.ok(await p.locator('#makena-promo-err').isHidden(), 'pas d’erreur pour un code que le client n’a pas tapé');
  assert.equal(await p.locator('#makena-referral-code').inputValue(), '');
  await p.locator('#makena-cart-checkout').click();
  await p.waitForTimeout(400);
  assert.equal(p.ctx.posts[0].referralCode.toUpperCase(), 'VIEUX1');
  assert.equal(p.ctx.posts[0].codeSaisi, undefined);
  await p.ctx.close();
});
