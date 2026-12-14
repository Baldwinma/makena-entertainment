// Accueil, « Content from past events » : photos verticales, 2 s par photo, collée au bloc suivant sans séparation.
// (« Past events » et « More than entertainment » ont quitté l'accueil : leurs tests sont retirés.)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (w = 375, h = 812, o = {}) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + '/', { waitUntil: 'load' }); return p; };

test('Content from past events : photos verticales, collée au bloc suivant, sans séparation', async () => {
  for (const theme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
    await ctx.addInitScript(t => { try { localStorage.setItem('makena-theme', t); } catch (e) {} }, theme);
    const p = await ctx.newPage(); await p.goto(srv.url + '/', { waitUntil: 'load' });
    await p.locator('#galerie').scrollIntoViewIfNeeded();
    /* le bloc qui suit est désormais « Get on the list » (#join) */
    const v = await p.evaluate(() => { const g = document.getElementById('galerie'), a = g.nextElementSibling, c = document.querySelector('#galerie .cf-c[aria-current=true]'); return { id: a.id, sep: g.querySelectorAll('.sep').length, bord: getComputedStyle(a).borderTopWidth, w: c.offsetWidth, h: c.offsetHeight, ecart: a.getBoundingClientRect().top - g.getBoundingClientRect().bottom }; });
    assert.ok(v.h / v.w >= 1.2, `photo verticale (${v.w}×${v.h})`);
    assert.equal(v.id, 'join');
    assert.equal(v.sep, 0); assert.equal(v.bord, '0px'); assert.ok(Math.abs(v.ecart) < 1);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    await ctx.close();
  }
});

test('Content from past events : une photo reste 2 secondes', async () => {
  const p = await page();
  await p.locator('#galerie').scrollIntoViewIfNeeded();
  const actif = () => p.evaluate(() => [...document.querySelectorAll('#galerie .cf-c')].findIndex(c => c.getAttribute('aria-current') === 'true'));
  await p.waitForTimeout(600); const a0 = await actif();
  await p.waitForFunction(a => [...document.querySelectorAll('#galerie .cf-c')].findIndex(c => c.getAttribute('aria-current') === 'true') !== a, a0, { timeout: 3000 });
  const t0 = Date.now(), a1 = await actif();
  await p.waitForFunction(a => [...document.querySelectorAll('#galerie .cf-c')].findIndex(c => c.getAttribute('aria-current') === 'true') !== a, a1, { timeout: 3000 });
  const d = Date.now() - t0;
  assert.ok(d > 1500 && d < 2700, `photo suivante après ${d} ms`);
});
