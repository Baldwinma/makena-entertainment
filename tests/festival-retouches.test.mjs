// Page festival (groupe d'events) : surtitres sur une ligne, preuve sociale après la date, « Last time » réduit,
// galerie qui défile seule, Good to know et Plan your week plus lisibles.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (chemin = '/afronation', { w = 375, h = 812, ...o } = {}) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + chemin, { waitUntil: 'load' }); return p; };

test('haut de page : surtitre, date et pastilles toujours sur une seule ligne', async () => {
  for (const chemin of ['/afronation', '/afro-plus-dc', '/fete-de-la-musique']) for (const w of [320, 375, 1280]) {
    const p = await page(chemin, { w });
    await p.evaluate(() => document.fonts.ready);
    const r = await p.evaluate(() => [...document.querySelectorAll('#top .fs-chp')].map(el => {
      const lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.3;
      const tops = new Set([...el.querySelectorAll('*'), el].flatMap(x => [...x.getClientRects()].map(r => Math.round(r.top / 4))));
      return { c: el.className, une: el.scrollWidth <= el.clientWidth + 1, h: el.getBoundingClientRect().height, lh, lignes: el.classList.contains('fs-chp') ? new Set([...el.children].map(x => Math.round(x.getBoundingClientRect().top))).size : null, fs: parseFloat(getComputedStyle(el).fontSize) };
    }));
    assert.equal(r.length, 1, chemin);
    for (const x of r) {
      assert.ok(x.une, `${chemin} ${w} ${x.c} : déborde`);
      if (x.lignes !== null) assert.equal(x.lignes, 1, `${chemin} ${w} pastilles sur une ligne`);
      else assert.ok(x.h < x.lh * 1.6, `${chemin} ${w} ${x.c} : ${x.h}px pour une ligne de ${x.lh}px`);
      assert.ok(x.fs >= 12, `${chemin} ${w} ${x.c} : ${x.fs}px`);
    }
    assert.deepEqual(p.errs, []);
  }
});

test('après la date : preuve sociale (FOMO) réglable dans l’admin, absente si vide', async () => {
  const html = await rendu('/afronation');
  assert.match(html, /<div class="fs-bp"[^>]*>[\s\S]*?<\/div>\s*<p class="fs-fomo"[^>]*>[\s\S]*?<b[^>]*>10K\+ people<\/b>/);
  const { schema } = await import('../netlify/functions/lib/site/modeles/festival.mjs');
  const f = schema.find(c => c.cle === 'fomo');
  assert.ok(f && f.champs.some(c => c.cle === 'chiffre') && f.champs.some(c => c.cle === 'texte'));
  assert.doesNotMatch(await rendu('/afro-plus-dc'), /class="fs-fomo"/);
  const p = await page('/afronation');
  const r = await p.$eval('.fs-fomo', el => ({ une: el.scrollWidth <= el.clientWidth + 1, fs: parseFloat(getComputedStyle(el).fontSize) }));
  assert.ok(r.fs >= 12);
});

test('« Last time » : quelques soirées seulement, puis « See all »', async () => {
  for (const w of [375, 1280]) {
    const p = await page('/afronation', { w });
    const vis = () => p.$$eval('#recap .fs-ev', l => l.filter(e => e.getClientRects().length).length);
    assert.ok(await vis() >= 2 && await vis() <= 4, `${w} : ${await vis()} soirées visibles`);
    const bt = p.locator('#recap .fs-tout');
    assert.match(await bt.textContent(), /See all 14/);
    assert.equal(await bt.getAttribute('aria-expanded'), 'false');
    assert.ok((await bt.boundingBox()).height >= 44);
    await bt.click(); await p.waitForTimeout(700);
    assert.equal(await vis(), 14);
    assert.equal(await bt.getAttribute('aria-expanded'), 'true');
    assert.deepEqual(p.errs, []);
  }
  const q = await page('/afronation', { javaScriptEnabled: false });
  assert.equal(await q.$$eval('#recap .fs-ev', l => l.filter(e => e.getClientRects().length).length), 14, 'sans JS : tout est lisible');
});

test('The vibe : les photos défilent seules, sans contour multicolore', async () => {
  for (const w of [375, 1280]) {
    const p = await page('/afronation', { w });
    await p.locator('#gal').scrollIntoViewIfNeeded();
    const s = p.locator('#gal .fs-strip');
    assert.ok(await s.evaluate(x => x.scrollWidth > x.clientWidth + 10), `${w} : la bande défile`);
    assert.ok(await p.$$eval('#gal .fs-gp', l => l.length && l.every(f => f.querySelector('img') && !f.querySelector('.bd'))), 'aucun contour multicolore');
    const x0 = await s.evaluate(x => x.scrollLeft);
    await p.waitForTimeout(4600);
    assert.ok(await s.evaluate(x => x.scrollLeft) > x0 + 20, `${w} : défilement automatique`);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(p.errs, []);
  }
  const q = await page('/afronation', { reducedMotion: 'reduce' });
  await q.locator('#gal').scrollIntoViewIfNeeded(); await q.waitForTimeout(4600);
  assert.equal(await q.$eval('#gal .fs-strip', x => x.scrollLeft), 0, 'mouvement réduit : pas de défilement');
});

test('Good to know en cartes, Plan your week clairement cliquable', async () => {
  for (const w of [375, 1280]) {
    const p = await page('/afronation', { w });
    const gi = await p.$$eval('#know .fs-gi', l => l.map(x => getComputedStyle(x).backgroundColor));
    assert.ok(gi.length && gi.every(c => c !== 'rgba(0, 0, 0, 0)'), 'chaque info est une carte');
    const gd = await p.$$eval('#guides a.fs-gd', l => l.map(a => ({ fl: !!a.querySelector('.fs-go'), lu: (a.querySelector('.fs-go')?.textContent || '').trim(), h: a.getBoundingClientRect().height })));
    assert.ok(gd.length);
    for (const g of gd) { assert.ok(g.fl, 'flèche/indication de lien'); assert.match(g.lu, /Read|→/); assert.ok(g.h >= 64); }
    assert.deepEqual(p.errs, []);
  }
});

test('The vibe sur PC : la bande se fait glisser à la souris', async () => {
  const p = await page('/afronation', { w: 1280, h: 900 });
  await p.locator('#gal').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  const s = p.locator('#gal .fs-strip');
  const r = await s.evaluate(x => { x.style.scrollBehavior = 'auto'; const b = x.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, l: x.scrollLeft }; });
  await p.mouse.move(r.x, r.y); await p.mouse.down(); await p.mouse.move(r.x - 150, r.y, { steps: 8 }); await p.mouse.move(r.x - 300, r.y, { steps: 8 }); await p.mouse.up();
  await p.waitForTimeout(600);
  assert.ok(await s.evaluate(x => x.scrollLeft) > r.l + 100, 'la bande a suivi la souris');
  assert.deepEqual(p.errs, []);
});
