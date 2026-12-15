// Panneau du panier : lisible en thème sombre comme en clair, total par ligne, cibles de 44 px.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const PANIER = [{ ticketId: 'welcome_party', quantity: 2 }, { ticketId: 'makena_boat_party', quantity: 1 }];
const lum = c => {
  const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
};
const contraste = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const ouvrir = async (theme, w = 375, panier = PANIER) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 760 } }); await horsLigne(ctx);
  await ctx.addInitScript(([t, v]) => { localStorage.setItem('makena-theme', t); if (v) localStorage.setItem('makena_cart', v); }, [theme, panier && JSON.stringify(panier)]);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/sign-up', { waitUntil: 'load' });
  await p.click('#mk-cart'); await p.waitForSelector('#makena-cart-panel.cart-panel--open'); await p.waitForTimeout(450);
  return p;
};
/* couleur du texte et fond réellement peint derrière (premier ancêtre opaque) */
const lire = (p, sel) => p.$$eval(sel, l => l.map(el => {
  let x = el, f = 'rgba(0, 0, 0, 0)';
  while (x && /rgba\(.*, 0\)|transparent/.test(f)) { f = getComputedStyle(x).backgroundColor; x = x.parentElement; }
  return { t: getComputedStyle(el).color, f, o: +getComputedStyle(el).opacity, px: parseFloat(getComputedStyle(el).fontSize) };
}));
const TEXTES = ['.cart-panel__title', '.cart-item__name', '.cart-item__price', '.cart-item__qty', '.cart-item__qty-btn', '.cart-item__total', '.cart-panel__total-row span', '#makena-cart-checkout'];

for (const theme of ['dark', 'light']) test(`panier ${theme} : chaque texte se lit sur son fond`, async () => {
  const p = await ouvrir(theme);
  for (const sel of TEXTES) {
    const l = await lire(p, '#makena-cart-panel ' + sel);
    assert.ok(l.length, `${sel} présent`);
    for (const e of l) { assert.ok(contraste(e.t, e.f) >= 4.5, `${theme} ${sel} : ${e.t} sur ${e.f}`); assert.ok(e.o >= 0.99, `${sel} sans transparence`); assert.ok(e.px >= 12, `${sel} ${e.px}px`); }
  }
  const fond = await p.$eval('#makena-cart-panel', e => { const c = getComputedStyle(e).backgroundColor; return c === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.documentElement).backgroundColor : c; }); /* panneau fondu dans le fond qui entoure la page */
  assert.equal(lum(fond) < 0.1, theme === 'dark', `fond du panneau ${fond}`);
  assert.deepEqual(p.errs, []);
});

test('panier sombre : aucun bouton ni champ resté blanc', async () => {
  const p = await ouvrir('dark', 375, [{ ticketId: 'pt27_pass_3', quantity: 1, name: '3X Access', price: 9900, currency: 'usd' }, ...PANIER]);
  const clairs = await p.$$eval('#makena-cart-panel button, #makena-cart-panel input', l => l.filter(e => e.getClientRects().length).map(e => getComputedStyle(e).backgroundColor).filter(c => { const m = c.match(/[\d.]+/g).map(Number); return (m[3] === undefined || m[3] > 0.5) && m[0] > 230 && m[1] > 230 && m[2] > 225; }));
  assert.deepEqual(clairs, []);
});

test('panier : total de chaque ligne, quantité modifiable, rien ne déborde, cibles de 44 px', async () => {
  for (const w of [375, 1280]) {
    const p = await ouvrir('light', w);
    assert.deepEqual(await p.$$eval('.cart-item__total', l => l.map(e => e.textContent.trim())), ['$60.00', '$70.00']);
    await p.click('.cart-item:first-child [data-action="inc"]');
    await p.waitForFunction(() => document.querySelector('.cart-item__total')?.textContent.trim() === '$90.00');
    const r = await p.evaluate(() => { const pn = document.querySelector('#makena-cart-panel'); return {
      petits: [...pn.querySelectorAll('button')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect()).filter(x => x.width < 44 || x.height < 44).length,
      deborde: pn.scrollWidth > pn.clientWidth + 1 || [...pn.querySelectorAll('.cart-item')].some(e => e.scrollWidth > e.clientWidth + 1),
      titre: pn.querySelector('.cart-panel__title').getBoundingClientRect().width > 60 }; });
    assert.deepEqual(r, { petits: 0, deborde: false, titre: true }, `largeur ${w}`);
    assert.deepEqual(p.errs, []);
  }
});

test('panier vide : message et lien lisibles en sombre', async () => {
  const p = await ouvrir('dark', 375, null);
  for (const sel of ['.cart-panel__empty', '#makena-cart-items a']) for (const e of await lire(p, sel)) assert.ok(contraste(e.t, e.f) >= 4.5 && e.o >= 0.99, `${sel} : ${e.t} sur ${e.f}`);
});
