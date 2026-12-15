// Formats des images : une même image garde le même format (largeur ÷ hauteur) sur téléphone et sur ordinateur.
// Exception assumée : la photo plein écran du haut de l'accueil, qui a sa propre version mobile dans l'admin.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const CAS = [
  ['/', '#ev-portimao .ev-im'], ['/', '#ev-dc .ev-im'], /* les cartes Group trips (.pm) ont quitté l'accueil */
  ['/afronation', '.fs-hg .fs-ph'], ['/afronation', '.fs-ev .fs-th'],
  ['/jamaica', '.fs-hg .fs-ph'], ['/events/portimao-2027-welcome-party', '.fs-ph'],
];
async function format(w, chemin, sel) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + chemin); await p.waitForTimeout(300);
  if (sel.startsWith('#ev-')) { await p.locator('#ac-cup').scrollIntoViewIfNeeded(); await p.waitForFunction(s => document.querySelector(s).offsetHeight > 0, sel); }
  const r = await p.$eval(sel, el => { const c = el.getBoundingClientRect(); return c.width / c.height; });
  await ctx.close(); return r;
}
for (const [chemin, sel] of CAS) test(`${chemin} ${sel} : même format à 375 et 1280 px`, async () => {
  const [m, d] = [await format(375, chemin, sel), await format(1280, chemin, sel)];
  assert.ok(Math.abs(m - d) / Math.min(m, d) <= 0.06, `375 : ${m.toFixed(2)} · 1280 : ${d.toFixed(2)}`);
});


test('programme : photo des cartes en 3:1 (choix du propriétaire)', async () => {
  for (const w of [375, 1280]) {
    const r = await format(w, '/afronation', '.fs-ev .fs-th');
    assert.ok(Math.abs(r - 3) < 0.1, `${w} px : ${r.toFixed(2)}`);
  }
});
