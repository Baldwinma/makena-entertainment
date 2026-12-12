// Accueil : « Past events » avance avec le défilement de la page (impossible à sauter), sans vide en haut ;
// « Content from past events » : photos verticales, 2 s par photo, même fond que le bloc suivant.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (w = 375, h = 812, o = {}) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + '/', { waitUntil: 'load' }); return p; };
const aller = (p, part) => p.evaluate(async part => { const pb = document.getElementById('pb'), sc = pb.querySelector('.pbs'), r = pb.getBoundingClientRect(); scrollTo({ top: scrollY + r.top - parseFloat(getComputedStyle(sc).top) + (r.height - sc.offsetHeight) * part, behavior: 'instant' }); await new Promise(r => setTimeout(r, 350)); }, part);

test('Past events : les éditions avancent avec le défilement de la page, pas dans une zone à part', async () => {
  for (const w of [375, 1280]) {
    const p = await page(w, 812);
    const etat = () => p.evaluate(() => { const s = document.getElementById('ps2'), sc = document.querySelector('#pb .pbs').getBoundingClientRect(); return { oy: getComputedStyle(s).overflowY, top: s.scrollTop, haut: Math.round(sc.top), bas: Math.round(sc.bottom), vh: innerHeight, on: document.querySelectorAll('#rail .nd.on').length, n: document.querySelectorAll('#rail .nd').length, d: [...document.querySelectorAll('#ps2 .dt')].map(x => +x.style.getPropertyValue('--d')) }; });
    await aller(p, 0);
    const e0 = await etat();
    assert.equal(e0.oy, 'hidden', 'aucun défilement intérieur à attraper au doigt');
    assert.ok(e0.top <= 2, 'première édition au départ');
    await aller(p, .5);
    const e1 = await etat();
    assert.ok(e1.top > 0, 'le défilement de la page fait avancer les éditions');
    assert.ok(e1.haut >= 0 && e1.bas <= e1.vh, `la scène reste à l’écran pendant le passage (${e1.haut} → ${e1.bas})`);
    await aller(p, 1);
    const e2 = await etat();
    assert.equal(e2.on, e2.n, 'toutes les éditions sont passées');
    assert.ok(e2.d.at(-1) > .95, 'la dernière édition est entièrement dévoilée');
    assert.deepEqual(p.errs, []);
  }
});

test('Past events : pas de vide entre le titre et la première édition', async () => {
  const p = await page();
  const v = await p.evaluate(() => { const s = document.getElementById('pst').getBoundingClientRect(), h = document.querySelector('#pst .mk-tt').getBoundingClientRect(), k = document.querySelector('#ps2 .kk').getBoundingClientRect(); return { haut: h.top - s.top, sous: k.top - h.bottom }; });
  assert.ok(v.haut <= 30, `titre à ${v.haut}px du haut du bloc`);
  assert.ok(v.sous <= 26, `première édition à ${v.sous}px du titre`);
});

test('Past events : tout est visible sans défilement en mouvement réduit', async () => {
  const p = await page(375, 812, { reducedMotion: 'reduce' });
  const v = await p.evaluate(() => ({ pos: getComputedStyle(document.querySelector('#pb .pbs')).position, n: document.querySelectorAll('#ps2 .pg2').length, h: document.getElementById('ps2').scrollHeight - document.getElementById('ps2').clientHeight }));
  assert.equal(v.pos, 'static'); assert.ok(v.n >= 2); assert.ok(v.h <= 1);
});

test('Content from past events : photos verticales, même fond que le bloc suivant, une seule séparation', async () => {
  for (const theme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
    await ctx.addInitScript(t => { try { localStorage.setItem('makena-theme', t); } catch (e) {} }, theme);
    const p = await ctx.newPage(); await p.goto(srv.url + '/', { waitUntil: 'load' });
    await p.locator('#galerie').scrollIntoViewIfNeeded();
    const v = await p.evaluate(() => { const g = document.getElementById('galerie'), a = document.querySelector('.ab'), c = document.querySelector('#galerie .cf-c[aria-current=true]'); return { fg: getComputedStyle(g).backgroundColor, fa: getComputedStyle(a).backgroundColor, sep: g.querySelectorAll('.sep').length, bord: getComputedStyle(a).borderTopWidth, w: c.offsetWidth, h: c.offsetHeight, ecart: a.getBoundingClientRect().top - g.getBoundingClientRect().bottom }; });
    assert.ok(v.h / v.w >= 1.2, `photo verticale (${v.w}×${v.h})`);
    assert.equal(v.fg, v.fa, theme + ' : même fond que « More than entertainment »');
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
