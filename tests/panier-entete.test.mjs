// Panier dans l'en-tête de tout le site, section panier en haut du menu, groupes du menu qui se plient en douceur.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const PANIER = [{ ticketId: 'welcome_party', quantity: 2 }, { ticketId: 'makena_boat_party', quantity: 1 }];
const page = async (chemin, { w = 375, h = 812, panier = null, ...o } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o }); await horsLigne(ctx);
  if (panier) await ctx.addInitScript(v => localStorage.setItem('makena_cart', v), JSON.stringify(panier));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'load' }); return p;
};
const CHEMINS = ['/', '/afronation', '/events/dc-welcome-party', '/sign-up', '/faq'];

test('en-tête : un bouton panier sur chaque page, 44 px, nommé, sans surcharger le téléphone', async () => {
  for (const chemin of CHEMINS) for (const w of [375, 1280]) {
    const p = await page(chemin, { w });
    const r = await p.evaluate(() => { const c = document.querySelector('#mk-top #mk-cart'); if (!c) return null; const bx = c.getBoundingClientRect(), t = document.querySelector('#mk-top .mk-pill--ink');
      return { w: bx.width, h: bx.height, nom: c.getAttribute('aria-label'), badge: c.querySelector('.mk-cart-n')?.hidden, billets: t ? getComputedStyle(t).display : 'none', deborde: document.documentElement.scrollWidth > innerWidth }; });
    assert.ok(r, `${chemin} ${w} : bouton panier présent`);
    assert.ok(r.w >= 44 && r.h >= 44, `${chemin} ${w} : ${r.w}×${r.h}`);
    assert.match(r.nom, /cart/i); assert.equal(r.badge, true, 'panier vide : pas de pastille');
    assert.equal(r.billets === 'none', w < 768, `${chemin} ${w} : bouton Tickets ${r.billets}`);
    assert.equal(r.deborde, false); assert.deepEqual(p.errs, [], chemin);
  }
});

test('en-tête : la pastille compte les billets du panier', async () => {
  const p = await page('/sign-up', { panier: PANIER });
  assert.equal(await p.$eval('#mk-cart .mk-cart-n', n => n.hidden ? '' : n.textContent), '3');
  assert.match(await p.getAttribute('#mk-cart', 'aria-label'), /3/);
});

test('en-tête : toucher le panier ouvre le panneau du panier, même hors des pages voyage', async () => {
  for (const chemin of ['/', '/sign-up']) {
    const p = await page(chemin, { panier: PANIER });
    await p.click('#mk-cart');
    await p.waitForSelector('#makena-cart-panel.cart-panel--open', { timeout: 5000 });
    assert.match(await p.textContent('#makena-cart-items'), /Welcome Party/);
    assert.deepEqual(p.errs, [], chemin);
  }
  const p = await page('/sign-up');
  await p.click('#mk-cart');
  await p.waitForSelector('#makena-cart-panel.cart-panel--open', { timeout: 5000 });
  assert.equal(await p.$$eval('#makena-cart-items a[href="/#events"]', l => l.length), 1, 'panier vide : lien vers les events');
});

test('menu : le panier passe en tête avec ses lignes et un bouton pour finaliser', async () => {
  for (const w of [375, 1280]) {
    const p = await page('/sign-up', { w, panier: PANIER });
    await p.click('#mk-mb'); await p.waitForTimeout(700);
    const r = await p.evaluate(() => { const s = document.getElementById('mk-mcart'); if (!s) return null; const n = document.querySelector('#mk-menu nav');
      return { vu: !s.hidden && s.getBoundingClientRect().height > 0, avant: !!(s.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING), lignes: [...s.querySelectorAll('li')].map(l => l.textContent.replace(/\s+/g, ' ').trim()), btn: s.querySelector('button.mk-mcart-go')?.getBoundingClientRect().height }; });
    assert.ok(r && r.vu, `${w} : section panier visible`); assert.ok(r.avant, 'au-dessus des liens');
    assert.equal(r.lignes.length, 2); assert.match(r.lignes[0], /Welcome Party.*2/);
    assert.ok(r.btn >= 44);
    await p.click('#mk-mcart .mk-mcart-go');
    await p.waitForTimeout(800);
    assert.equal(await p.$eval('#mk-menu', m => m.classList.contains('on')), false, 'le menu se ferme');
    assert.equal(await p.$$eval('#makena-checkout-modal', l => l.length), 1, 'le paiement s’ouvre');
    assert.deepEqual(p.errs, []);
  }
  const p = await page('/sign-up');
  await p.click('#mk-mb'); await p.waitForTimeout(700);
  assert.equal(await p.$eval('#mk-mcart', s => s.hidden), true, 'panier vide : pas de section');
});

test('menu : Destinations se plie et se déplie avec une animation', async () => {
  const p = await page('/sign-up');
  await p.click('#mk-mb'); await p.waitForTimeout(700);
  const g = '#mk-menu details.mk-menu-grp';
  const H = () => p.$eval(g, s => s.getBoundingClientRect().height), h0 = await H(), hs = await p.$eval(g + ' summary', s => s.getBoundingClientRect().height);
  assert.ok(h0 - hs > 40);
  await p.click(g + ' summary');
  const mi = await p.$eval(g, s => s.getAnimations().filter(a => a.playState === 'running').length);
  assert.ok(mi >= 1, 'pliage animé');
  await p.waitForTimeout(600);
  assert.equal(await p.$eval(g, d => d.open), false);
  assert.equal(await p.getAttribute(g + ' summary', 'aria-expanded'), 'false');
  await p.click(g + ' summary');
  const mo = await p.$eval(g, s => s.getAnimations().filter(a => a.playState === 'running').length);
  assert.ok(mo >= 1, 'dépliage animé');
  await p.waitForTimeout(600);
  assert.equal(await p.$eval(g, d => d.open), true);
  assert.ok(Math.abs(await H() - h0) < 2);
  assert.deepEqual(p.errs, []);
  const q = await page('/sign-up', { reducedMotion: 'reduce' });
  await q.click('#mk-mb'); await q.waitForTimeout(300);
  await q.click(g + ' summary'); await q.waitForTimeout(30);
  assert.equal(await q.$eval(g, d => d.open), false, 'mouvement réduit : immédiat');
});
