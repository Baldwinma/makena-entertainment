// Barre de paiement : chaque ligne se corrige (− quantité +, retirer) ; page Cart : même offre de pass que la barre
// (quantités comprises, seulement quand le panier monte) avec Switch en un clic.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, toutVoir, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b, OFFRES;
before(async () => { srv = await serveur(); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: new Date('2026-12-11T12:00:00Z') }); /* Portimão annoncé dans le dépôt : servi en vente, comme par le serveur de test */ });
/* offres du panier servies comme en production (le serveur de test ne sert pas les fonctions) */
const contexte = async () => { const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFFRES) })); return ctx; };
after(async () => { await b.close(); srv.close(); });

const page = async () => {
  const ctx = await contexte();
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' }); return p;
};
const ajouter = async (p, q = 1) => {
  const dr = await p.$('#programme .fs-dr');
  for (let k = 1; k < q; k++) await (await dr.$('.fs-qp')).click();
  await (await dr.$('.fs-add')).click();
  await p.waitForSelector('.fs-cb:not([hidden]) .fs-cb-ls li', { state: 'attached' });
  return dr;
};
const panier = p => p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart') || '[]').map(i => ({ id: i.ticketId, q: i.quantity, ev: i.events })));

test('barre : − et + changent la quantité d’une ligne, ✕ la retire ; cibles de 44 px', async () => {
  const p = await page();
  const dr = await ajouter(p);
  await p.click('.fs-cb-tg');
  const li = await p.$('.fs-cb-ls li');
  const tailles = await li.$$eval('button', bs => bs.map(x => { const r = x.getBoundingClientRect(); return [x.getAttribute('aria-label'), r.width, r.height]; }));
  assert.equal(tailles.length, 3);
  for (const [l, w, h] of tailles) { assert.ok(l, 'libellé'); assert.ok(w >= 44 && h >= 44, `${l} ${w}×${h}`); }
  await (await li.$('.fs-cb-qp')).click();
  await p.waitForFunction(() => /× 2/.test(document.querySelector('.fs-cb-ls li').textContent));
  assert.equal((await panier(p))[0].q, 2);
  assert.match(await (await dr.$('.fs-add')).textContent(), /In cart · 2/);
  await (await p.$('.fs-cb-ls li .fs-cb-qm')).click();
  await p.waitForFunction(() => /× 1/.test(document.querySelector('.fs-cb-ls li').textContent));
  await (await p.$('.fs-cb-ls li .fs-cb-x')).click();
  await p.waitForFunction(() => document.querySelector('.fs-cb').hidden);
  assert.deepEqual(await panier(p), []);
  assert.deepEqual(p.errs, []);
});

test('page Cart : 1 soirée pour 2 → offre du 3X avec Switch, qui remplace la soirée par le pass', async () => {
  const p = await page();
  await ajouter(p, 2);
  await p.evaluate(() => window.MakenaCart.open());
  await p.waitForSelector('#makena-cart-panel .cart-of');
  const r = await p.$eval('#makena-cart-panel .cart-of', o => ({ texte: o.textContent, bouton: o.querySelector('button').textContent }));
  assert.match(r.texte, /One more party for €\d+\./);
  assert.equal(r.bouton, 'Switch to pass');
  assert.match(r.texte, /3X Access/);
  const ev = (await panier(p))[0].id;
  await p.click('#makena-cart-panel .cart-of button');
  /* sur la page du pass : la feuille de choix s'ouvre avec la soirée déjà placée deux fois, il reste une place */
  await p.waitForFunction(() => document.querySelector('dialog.pk-sh') && document.querySelector('dialog.pk-sh').open);
  assert.equal(await p.$eval(`dialog.pk-sh .pk-o[data-e="${ev}"] output`, o => o.textContent), '2');
  await p.click(`dialog.pk-sh .pk-o:not([hidden]):not([data-e="${ev}"]) .pk-pl`);
  await p.click('dialog.pk-sh .pk-ok');
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('makena_cart')).some(i => i.ticketId === 'pt27_pass_3'));
  const c = await panier(p);
  assert.deepEqual(c.map(i => i.id), ['pt27_pass_3']);
  assert.equal(c[0].ev.length, 3);
  assert.equal(c[0].ev.filter(x => x === ev).length, 2);
  assert.deepEqual(p.errs, []);
});

test('page Cart : pas d’offre quand le pass ne fait pas monter le panier (4 × 15 € contre Elite 59 €)', async () => {
  const p = await page();
  await ajouter(p, 4);
  await p.evaluate(() => window.MakenaCart.open());
  await p.waitForSelector('#makena-cart-panel .cart-item');
  await p.waitForTimeout(400);
  assert.equal(await p.$('#makena-cart-panel .cart-of'), null);
});

test('page Cart ailleurs : Switch ouvre la page du pass et y reprend le choix', async () => {
  const ctx = await contexte();
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/', { waitUntil: 'load' });
  await p.evaluate(() => localStorage.setItem('makena_cart', JSON.stringify([{ ticketId: 'pt27_welcome_party', quantity: 2, price: 1500, currency: 'eur', name: 'Welcome Party' }])));
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.waitForSelector('#makena-cart-panel .cart-of button');
  await p.click('#makena-cart-panel .cart-of button');
  await p.waitForURL(/\/afronation/);
  await p.waitForFunction(() => document.querySelector('dialog.pk-sh') && document.querySelector('dialog.pk-sh').open);
  assert.equal(await p.$eval('dialog.pk-sh .pk-o[data-e="pt27_welcome_party"] output', o => o.textContent), '2');
  assert.deepEqual(p.errs, []);
});

test('barre, 375 px : chaque ligne tient sur une seule ligne (nom le plus long, quantité 10), texte ≥ 12 px', async () => {
  const p = await page();
  await toutVoir(p);
  const n = await p.$$eval('#programme .fs-dr', ds => ds.reduce((a, x, k) => (x.dataset.soiree || '').length > (ds[a].dataset.soiree || '').length ? k : a, 0));
  const dr = (await p.$$('#programme .fs-dr'))[n]; await dr.scrollIntoViewIfNeeded();
  for (let k = 1; k < 10; k++) await (await dr.$('.fs-qp')).click();
  await (await dr.$('.fs-add')).click();
  await p.waitForSelector('.fs-cb:not([hidden]) .fs-cb-ls li', { state: 'attached' });
  await p.click('.fs-cb-tg'); await p.waitForTimeout(500);
  const l = await p.$eval('.fs-cb-ls li', li => {
    const r = li.getBoundingClientRect(), enfants = [...li.children].map(x => x.getBoundingClientRect());
    const tailles = [...li.querySelectorAll('*')].filter(x => x.childNodes.length && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(x => parseFloat(getComputedStyle(x).fontSize));
    return { h: r.height, centres: enfants.map(x => Math.round(x.top + x.height / 2)), min: Math.min(...tailles), texte: li.textContent };
  });
  assert.ok(l.h <= 56, `hauteur ${l.h}`);
  assert.ok(Math.max(...l.centres) - Math.min(...l.centres) <= 4, `alignés ${l.centres}`);
  assert.ok(l.min >= 12, `taille ${l.min}`);
  assert.match(l.texte, /× ?10/);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});
