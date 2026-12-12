// The Vibe : photos nettes, sans halo, contour néon ni lumière autour (demande du propriétaire).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

for (const colorScheme of ['light', 'dark']) test(`The Vibe sans halo ni contour lumineux (${colorScheme})`, async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme }); await horsLigne(ctx);
  const p = await ctx.newPage();
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  await p.locator('#gal').scrollIntoViewIfNeeded();
  await p.waitForTimeout(800);
  const r = await p.evaluate(() => {
    const deco = el => { const cs = getComputedStyle(el); return cs.boxShadow !== 'none' || cs.filter !== 'none' || (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0); };
    const fig = [...document.querySelectorAll('#gal .fs-gp')];
    return {
      calques: document.querySelectorAll('.fs-pb, [data-paper-shader]').length,
      script: !!document.querySelector('script[src*="vibe.js"]'),
      canvas: document.querySelectorAll('#gal canvas').length,
      deco: fig.filter(f => deco(f) || [...f.children].some(deco) || ['::before', '::after'].some(ps => { const cs = getComputedStyle(f, ps); return cs.content !== 'none' && cs.content !== 'normal'; })).length,
      n: fig.length,
    };
  });
  assert.ok(r.n > 0);
  assert.equal(r.calques, 0, 'aucun calque lumineux');
  assert.equal(r.script, false);
  assert.equal(r.canvas, 0);
  assert.equal(r.deco, 0, 'aucune ombre, lueur ou contour sur les photos');
  await ctx.close();
});
