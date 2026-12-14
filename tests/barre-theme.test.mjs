// Barre de paiement du programme : claire en thème clair, sombre en thème sombre (demande du 2026-12-13) ;
// chaque texte lisible (contraste ≥ 4,5:1) sur le fond de la barre.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

for (const th of ['light', 'dark']) test(`barre (${th}) : fond du thème, textes lisibles`, async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, colorScheme: th }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  const dr = await p.$('#programme .fs-dr'); await dr.scrollIntoViewIfNeeded(); await (await dr.$('.fs-add')).click();
  await p.waitForSelector('.fs-cb:not([hidden])'); await p.click('.fs-cb-tg'); await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const rgb = c => c.match(/[\d.]+/g).slice(0, 3).map(Number);
    const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const fond = getComputedStyle(document.querySelector('.fs-cb')).backgroundColor;
    const sels = ['.fs-cb-tg', '.fs-cb-t small', '.fs-cb-t b', '.fs-cb-ls .fs-cb-d', '.fs-cb-ls .fs-cb-n', '.fs-cb-ls b', '.fs-cb-ed button'];
    return { fond: lum(fond), ratios: sels.map(s => { const el = document.querySelector(s); return [s, el ? +ratio(getComputedStyle(el).color, fond).toFixed(2) : null]; }) };
  });
  if (th === 'light') assert.ok(r.fond > .7, `fond clair ${r.fond}`); else assert.ok(r.fond < .1, `fond sombre ${r.fond}`);
  for (const [s, x] of r.ratios) assert.ok(x >= 4.5, `${s} contraste ${x}`);
  await ctx.close();
});
