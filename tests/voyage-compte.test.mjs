// Page trip : compte à rebours centré, avec secondes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

for (const w of [375, 1280]) test(`trip (${w}px) : compte à rebours centré, avec secondes`, async () => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/jamaica', { waitUntil: 'load' });
  await p.waitForSelector('#top .fs-cd:not([hidden])');
  const r = await p.evaluate(() => {
    const cd = document.querySelector('#top .fs-cd'), u = cd.querySelector('.fs-u').getBoundingClientRect(), col = cd.getBoundingClientRect();
    return { sec: !!cd.querySelector('[data-u="s"]'), gauche: u.left - col.left, droite: col.right - u.right, page: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
  });
  assert.ok(r.sec, 'secondes');
  assert.ok(Math.abs(r.gauche - r.droite) <= 2, `centré ${r.gauche} / ${r.droite}`);
  assert.ok(r.page, 'pas de débordement');
  await ctx.close();
});
