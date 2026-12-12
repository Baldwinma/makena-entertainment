// Formats des images : une même image garde le même format (largeur ÷ hauteur) sur téléphone et sur ordinateur.
// Exception assumée : la photo plein écran du haut de l'accueil, qui a sa propre version mobile dans l'admin.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const CAS = [
  ['/', '#ev-portimao'], ['/', '#ev-dc'], ['/', '.pm .im'],
  ['/afronation', '.fs-hg .fs-ph'], ['/afronation', '.fs-ev .fs-th'],
  ['/jamaica', '.fs-hg .fs-ph'], ['/events/portimao-2027-welcome-party', '.fs-ph'],
];
async function format(w, chemin, sel) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + chemin); await p.waitForTimeout(300);
  if (sel.startsWith('#ev-')) { await p.waitForFunction(() => document.querySelector('#ac-cfl [aria-pressed="true"]') && document.querySelector('#ac-board .rowb:not([hidden])')); await p.locator('#ac-cup').scrollIntoViewIfNeeded(); await p.waitForFunction(() => getComputedStyle(document.getElementById('ac-cup')).transform === 'none'); if (await p.getAttribute('#ac-cfl [data-f="all"]', 'aria-pressed') !== 'true') await p.click('#ac-cfl [data-f="all"]'); await p.waitForFunction(s => document.querySelector(s).offsetHeight > 0, sel); }
  const r = await p.$eval(sel, el => { const c = el.getBoundingClientRect(); return c.width / c.height; });
  await ctx.close(); return r;
}
for (const [chemin, sel] of CAS) test(`${chemin} ${sel} : même format à 375 et 1280 px`, async () => {
  const [m, d] = [await format(375, chemin, sel), await format(1280, chemin, sel)];
  assert.ok(Math.abs(m - d) / Math.min(m, d) <= 0.06, `375 : ${m.toFixed(2)} · 1280 : ${d.toFixed(2)}`);
});

for (const w of [375, 1280]) test(`/ cartes Group trips : le texte reste sous la photo (${w} px)`, async () => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/');
  const r = await p.$$eval('.ac .pm', l => l.map(pm => { const im = pm.querySelector('.im').getBoundingClientRect(), t = pm.querySelector('h3').getBoundingClientRect(); return t.top - im.bottom; }));
  await ctx.close();
  assert.ok(r.length && r.every(d => d >= 0), `écart titre/photo : ${r}`);
});
