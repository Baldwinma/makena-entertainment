// Panier du site : quand tous les billets ont le paiement en plusieurs fois, le choix « Pay in full / Pay in N » apparaît
// (montant du jour et échéances), le paiement part avec plusieursFois ; sinon rien ne change.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b, OFFRES;
before(async () => { srv = await serveur(); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: new Date('2026-12-11T12:00:00Z') }); });
after(async () => { await b.close(); srv.close(); });

const APERCU = { offert: true, fois: 3, acompte: 5000, total: 15000, devise: 'eur', echeances: [{ date: '2027-01-15', montant: 5000 }, { date: '2027-02-15', montant: 5000 }] };

async function page({ apercu = APERCU, largeur = 375 } = {}) {
  const ctx = await b.newContext({ viewport: { width: largeur, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFFRES) }));
  const appels = { apercu: [], paiement: [] };
  await ctx.route('**/.netlify/functions/paiement-fois-apercu', r => { appels.apercu.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(apercu) }); });
  await ctx.route('**/.netlify/functions/create-checkout-session', r => { appels.paiement.push(JSON.parse(r.request().postData())); r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'stop', champ: 'fois' }) }); });
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.appels = appels;
  await p.goto(srv.url + '/portimao', { waitUntil: 'load' });
  const dr = await p.$('#programme .fs-dr');
  await (await dr.$('.fs-add')).click();
  await p.waitForSelector('.fs-cb:not([hidden]) .fs-cb-ls li', { state: 'attached' });
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.waitForSelector('#makena-cart-panel .cart-item');
  return p;
}

for (const largeur of [375, 1280]) test(`choix Pay in full / Pay in 3 à ${largeur} px : montant du jour, échéances, paiement avec plusieursFois`, async () => {
  const p = await page({ largeur });
  await p.waitForSelector('#makena-cart-fois:not([hidden])');
  assert.equal(p.appels.apercu[0].items.length, 1);
  const t = await p.$eval('#makena-cart-fois', f => f.textContent);
  assert.match(t, /Pay in full/);
  assert.match(t, /Pay in 3/);
  assert.match(t, /€50\.00 today/);
  assert.equal(await p.$eval('#makena-cart-fois input[value="0"]', i => i.checked), true, 'payer en une fois par défaut');
  assert.equal(await p.$eval('#makena-fois-ech', o => o.hidden), true);
  await p.click('#makena-cart-fois label:has(input[value="1"])');
  assert.equal(await p.$eval('#makena-fois-ech', o => o.hidden), false);
  assert.equal(await p.$$eval('#makena-fois-ech li', l => l.length), 3, 'aujourd’hui + 2 échéances');
  const cibles = await p.$$eval('#makena-cart-fois label', ls => ls.map(l => l.getBoundingClientRect().height));
  assert.ok(cibles.every(h => h >= 44), cibles.join());
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await p.click('#makena-cart-checkout');
  await p.waitForFunction(() => document.querySelector('.checkout-modal__error'));
  assert.equal(p.appels.paiement[0].plusieursFois, true);
  assert.deepEqual(p.errs, []);
});

test('pas de paiement en plusieurs fois pour ce panier : aucun choix, paiement normal', async () => {
  const p = await page({ apercu: { offert: false } });
  await p.waitForFunction(() => true);
  await new Promise(r => setTimeout(r, 600));
  assert.equal(p.appels.apercu.length, 1, 'aperçu demandé');
  assert.equal(await p.$eval('#makena-cart-fois', f => f.hidden), true);
  await p.click('#makena-cart-checkout');
  await p.waitForFunction(() => document.querySelector('.checkout-modal__error'));
  assert.equal(p.appels.paiement[0].plusieursFois, undefined);
});

test('barre de paiement de la page : panier éligible → le panier s’ouvre avec le choix, au lieu du paiement direct', async () => {
  const p = await page();
  await p.evaluate(() => { document.getElementById('makena-cart-close').click(); });
  await p.evaluate(() => window.MakenaCart.checkout());
  await p.waitForSelector('#makena-cart-panel.cart-panel--open #makena-cart-fois:not([hidden])');
  assert.equal(p.appels.paiement.length, 0);
});

for (const largeur of [360, 1280]) test(`acheteur aux États-Unis à ${largeur} px : montant en dollars sous le total, caché en plusieurs fois`, async () => {
  const p = await page({ largeur, apercu: { ...APERCU, dollars: { total: 18750, base: 15000 } } });
  await p.waitForSelector('#makena-cart-dollars:not([hidden])');
  assert.match(await p.textContent('#makena-cart-dollars'), /US dollars: about \$187\.50/);
  assert.equal(typeof p.appels.apercu[0].tz, 'string');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  if (process.env.CAPTURES) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.CAPTURES}/panier-dollars-${largeur}.png` }); }
  await p.click('#makena-cart-fois label:has(input[value="1"])');
  await p.waitForSelector('#makena-cart-dollars', { state: 'hidden' });
  await p.click('#makena-cart-checkout');
  await p.waitForFunction(() => document.querySelector('.checkout-modal__error'));
  assert.equal(typeof p.appels.paiement[0].tz, 'string');
  assert.equal(p.appels.paiement[0].pays_client, undefined);
  assert.deepEqual(p.errs, []);
});

test('hors des États-Unis : aucune ligne en dollars', async () => {
  const p = await page();
  await p.waitForSelector('#makena-cart-fois:not([hidden])');
  assert.equal(await p.$eval('#makena-cart-dollars', e => e.hidden), true);
});
