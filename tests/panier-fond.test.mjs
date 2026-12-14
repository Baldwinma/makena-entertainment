// CART et MENU ouverts sur une page avec barre de paiement (Portimão) : un seul fond derrière le panneau
// (le body, réduit à la marge de la barre, ne peint plus un rectangle clair en haut) ; CART large de 70 % de l'écran au plus.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ouvrir = async (w, quoi) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"soirees":[],"passes":[]}' }));
  await ctx.addInitScript(() => localStorage.setItem('makena_cart', JSON.stringify([{ ticketId: 'pt27_welcome_party', quantity: 2, name: 'Welcome Party', price: 1500, currency: 'eur' }])));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  await p.mouse.wheel(0, 1500); await p.waitForTimeout(600);
  if (quoi === 'cart') await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  else await p.evaluate(() => document.getElementById('mk-mb').click());
  await p.waitForTimeout(1200);
  return p;
};
/* couleur peinte derrière le panneau, en haut et plus bas : body et html doivent donner la même */
const fonds = p => p.evaluate(() => [60, 400].map(y => { const x = innerWidth - 30;
  const e = document.elementsFromPoint(x, y).find(el => { const c = getComputedStyle(el).backgroundColor; return c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent'; });
  return e ? e.tagName + ' ' + getComputedStyle(e).backgroundColor : 'aucun'; }));

/* points du haut de l'écran (hors page reculée) où le body peint son propre fond */
const corps = p => p.evaluate(() => { const out = []; for (let x = 2; x < innerWidth; x += 16) for (const y of [20, 80, 140]) {
  const e = document.elementsFromPoint(x, y).find(el => { const c = getComputedStyle(el).backgroundColor; return c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent'; });
  if (e && e.tagName === 'BODY') out.push(x + ',' + y); } return out.slice(0, 5); });

for (const w of [375, 1280]) {
  test(`${w} px, Portimão : CART sans double fond, panneau ≤ 70 % de l'écran`, async () => {
    const p = await ouvrir(w, 'cart');
    const [haut, bas] = await fonds(p);
    assert.equal(haut.split(' ').slice(1).join(' '), bas.split(' ').slice(1).join(' '), `${haut} / ${bas}`);
    assert.deepEqual(await corps(p), [], 'le body ne peint pas derrière le panneau');
    const r = await p.locator('.cart-panel').evaluate(e => e.getBoundingClientRect().width);
    assert.ok(r <= w * 0.7 + 1, `largeur ${r} > 70 % de ${w}`);
    const debord = await p.evaluate(() => [...document.querySelectorAll('.cart-panel .cart-item, .cart-panel__footer')].some(e => e.scrollWidth > e.clientWidth + 1));
    assert.equal(debord, false, 'rien ne déborde dans le panneau');
    assert.deepEqual(p.errs, []); await p.context().close();
  });
  test(`${w} px, Portimão : MENU sans double fond`, async () => {
    const p = await ouvrir(w, 'menu');
    assert.deepEqual(await corps(p), [], 'le body peint un rectangle derrière le menu');
    assert.deepEqual(p.errs, []); await p.context().close();
  });
}
